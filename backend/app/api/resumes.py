import re
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, File, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import Ai, Docs
from app.api.schemas import FactOut, ImportCheck, PieceOut, ResumeDetail, ResumeOut, TemplateOut, VersionOut
from app.core.auth import Db, User
from app.core.errors import Invalid
from app.db.models import Fact, Resume, ResumeVersion
from app.services import resumes
from app.services.fields import ResumeFields, compare
from app.services.profiles import owned
from app.services.templates import TEMPLATES

router = APIRouter(tags=["Resumes"])
Kind = Literal["pdf", "docx", "tex"]
TYPES = {"pdf": "application/pdf", "tex": "application/x-tex",
         "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}


class TemplateChoice(BaseModel):
    template: str


def file_response(data: bytes, kind: str, name: str, inline: bool = False) -> Response:
    name = re.sub(r"[^A-Za-z0-9 ._-]", "", name).strip() or "resume"
    return Response(data, media_type=TYPES[kind], headers={
        "Content-Disposition": f'{"inline" if inline else "attachment"}; filename="{name}.{kind}"',
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@router.get("/templates")
def list_templates(user: User) -> list[TemplateOut]:
    return [TemplateOut.model_validate(t) for t in TEMPLATES.values()]


@router.get("/resumes")
def list_resumes(user: User, db: Db) -> list[ResumeOut]:
    found = db.scalars(select(Resume).where(Resume.owner_id == user.id).order_by(Resume.created_at.desc()))
    return [ResumeOut.model_validate(r) for r in found]


@router.post("/resumes", status_code=201)
def upload_resume(file: Annotated[UploadFile, File()], user: User, db: Db, ai: Ai, documents: Docs) -> ResumeOut:
    data = file.file.read(resumes.MAX_UPLOAD + 1)
    return ResumeOut.model_validate(resumes.import_resume(db, ai, documents, user.id, file.filename or "", data))


@router.get("/resumes/{resume_id}")
def get_resume(resume_id: UUID, user: User, db: Db) -> ResumeDetail:
    resume = owned(db, Resume, user.id, resume_id)
    versions = resumes.versions(db, resume)
    check = None
    if not resume.confirmed:
        fields = ResumeFields.model_validate(versions[0].fields)
        check = ImportCheck(lines=[line["text"] for line in resume.extracted or []], fields=fields,
                            left_out=compare(resume.extracted or [], fields)[0], sorted_by=resume.sorted_by)
    return ResumeDetail(resume=ResumeOut.model_validate(resume), check=check,
                        versions=[VersionOut.model_validate(v) for v in versions],
                        pieces=[PieceOut.model_validate(p) for p in resumes.pieces(versions[0])])


@router.post("/resumes/{resume_id}/confirm")
def confirm_import(resume_id: UUID, fields: ResumeFields, user: User, db: Db) -> ResumeOut:
    return ResumeOut.model_validate(resumes.confirm_import(db, user.id, resume_id, fields))


@router.get("/resumes/{resume_id}/original")
def download_original(resume_id: UUID, user: User, db: Db) -> Response:
    resume = owned(db, Resume, user.id, resume_id)
    return file_response(resume.original, resume.source_format, resume.name)


@router.delete("/resumes/{resume_id}", status_code=204)
def delete_resume(resume_id: UUID, user: User, db: Db) -> None:
    db.delete(owned(db, Resume, user.id, resume_id))
    db.commit()


@router.post("/versions/{version_id}/template", status_code=201)
def switch_template(version_id: UUID, choice: TemplateChoice, user: User, db: Db) -> VersionOut:
    base = owned(db, ResumeVersion, user.id, version_id)
    if base.fields is None:
        raise Invalid("LaTeX resumes keep their own layout.")
    if not owned(db, Resume, user.id, base.resume_id).confirmed:
        raise Invalid("Check the imported resume first.")
    template = resumes.require_template(choice.template)
    if template == base.template:
        return VersionOut.model_validate(base)
    version = resumes.add_version(db, base, source=None, fields=base.fields, template=template, job_id=base.job_id)
    db.commit()
    return VersionOut.model_validate(version)


@router.get("/versions/{version_id}/export.{kind}")
def export(version_id: UUID, kind: Kind, user: User, db: Db, documents: Docs, template: str | None = None,
           inline: bool = False) -> Response:
    version = owned(db, ResumeVersion, user.id, version_id)
    resume = owned(db, Resume, user.id, version.resume_id)
    if not resume.confirmed:
        raise Invalid("Check the imported resume first.")
    return file_response(resumes.export(documents, version, kind, template), kind, f"{resume.name} v{version.number}", inline)


@router.get("/facts")
def list_facts(user: User, db: Db) -> list[FactOut]:
    return [FactOut.model_validate(f) for f in resumes.facts(db, user.id)]


@router.delete("/facts/{fact_id}", status_code=204)
def delete_fact(fact_id: UUID, user: User, db: Db) -> None:
    db.delete(owned(db, Fact, user.id, fact_id))
    db.commit()
