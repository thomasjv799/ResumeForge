from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import Pages
from app.api.schemas import EventOut, JobDetail, JobOut, JobVersion, MatchOut, TailoringSummary
from app.core.auth import Db, User
from app.db.models import Job, Resume, ResumeVersion, Tailoring
from app.services import jobs, tailoring
from app.services.jobpage import JobPage
from app.services.profiles import owned
from app.services.score import Requirement

router = APIRouter(prefix="/jobs", tags=["Jobs"])


class Link(BaseModel):
    url: str = Field(min_length=1, max_length=2048)


class JobEdit(jobs.JobInput):
    revision: int


class Requirements(BaseModel):
    requirements: list[Requirement] = Field(max_length=30)


@router.get("")
def list_jobs(user: User, db: Db) -> list[JobOut]:
    return [JobOut.model_validate(job) for job in jobs.all_jobs(db, user.id)]


@router.post("", status_code=201)
def create_job(data: jobs.JobInput, user: User, db: Db) -> JobOut:
    return JobOut.model_validate(jobs.create(db, user.id, data))


@router.post("/read-link")
def read_link(link: Link, user: User, pages: Pages) -> JobPage:
    """Fills in the form from a posting. Nothing is saved until the person saves the job."""
    return pages.read(link.url.strip())


def tailoring_summaries(db, owner: UUID, job_id: UUID | None = None, limit: int = 50) -> list[TailoringSummary]:
    query = (select(Tailoring, Job, Resume).join(Job, Tailoring.job_id == Job.id)
             .join(ResumeVersion, Tailoring.version_id == ResumeVersion.id)
             .join(Resume, ResumeVersion.resume_id == Resume.id)
             .where(Tailoring.owner_id == owner).order_by(Tailoring.created_at.desc()).limit(limit))
    if job_id:
        query = query.where(Tailoring.job_id == job_id)
    return [TailoringSummary(id=t.id, job_id=j.id, resume_id=r.id, resume_name=r.name, job_title=j.title,
                             company=j.company, status=t.status, saved=t.result_version_id is not None,
                             created_at=t.created_at) for t, j, r in db.execute(query)]


@router.get("/{job_id}")
def get_job(job_id: UUID, user: User, db: Db) -> JobDetail:
    job = owned(db, Job, user.id, job_id)
    rows = db.execute(select(ResumeVersion, Resume.name).join(Resume, ResumeVersion.resume_id == Resume.id)
                      .where(ResumeVersion.owner_id == user.id, Resume.confirmed)
                      .order_by(ResumeVersion.created_at.desc())).all()
    versions = [JobVersion(id=v.id, resume_id=v.resume_id, number=v.number, template=v.template, job_id=v.job_id,
                           created_at=v.created_at, resume_name=name) for v, name in rows]
    versions.sort(key=lambda v: v.job_id != job.id)  # versions made for this job come first
    return JobDetail(job=JobOut.model_validate(job), versions=versions,
                     history=[EventOut.model_validate(e) for e in jobs.history(db, job)],
                     tailorings=tailoring_summaries(db, user.id, job.id))


@router.get("/{job_id}/match")
def check_match(job_id: UUID, resume_id: UUID, user: User, db: Db) -> MatchOut:
    """How well a resume fits this job. Doesn't use AI or count towards the daily limit."""
    return MatchOut.model_validate(tailoring.match(db, user.id, resume_id, job_id))


@router.put("/{job_id}")
def edit_job(job_id: UUID, data: JobEdit, user: User, db: Db) -> JobOut:
    values = jobs.JobInput(**data.model_dump(exclude={"revision"}))
    return JobOut.model_validate(jobs.edit(db, user.id, job_id, values, data.revision))


@router.patch("/{job_id}/application")
def update_application(job_id: UUID, change: jobs.ApplicationUpdate, user: User, db: Db) -> JobOut:
    return JobOut.model_validate(jobs.update_application(db, user.id, job_id, change))


@router.put("/{job_id}/requirements")
def set_requirements(job_id: UUID, data: Requirements, user: User, db: Db) -> JobOut:
    return JobOut.model_validate(jobs.set_requirements(db, user.id, job_id, data.requirements))


@router.delete("/{job_id}", status_code=204)
def delete_job(job_id: UUID, user: User, db: Db) -> None:
    jobs.delete(db, user.id, job_id)
