from typing import Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Request, Response
from pydantic import BaseModel, Field

from app.api.deps import Ai, Docs
from app.api.jobs import tailoring_summaries
from app.api.resumes import file_response
from app.api.schemas import EditOut, JobOut, MessageOut, ResumeOut, TailoringOut, TailoringSummary, VersionOut
from app.core.auth import Db, User
from app.services import assistant, resumes, tailoring

router = APIRouter(prefix="/tailorings", tags=["Tailoring"])


class NewTailoring(BaseModel):
    resume_id: UUID
    job_id: UUID


class Decision(BaseModel):
    decision: Literal["accepted", "rejected", "pending"]


class Wording(BaseModel):
    new_text: str = Field(min_length=1, max_length=1000)


class Question(BaseModel):
    content: str = Field(min_length=1, max_length=4000)


def show(state: tailoring.State) -> TailoringOut:
    before, after = state.scores()
    t = state.tailoring
    return TailoringOut(
        id=t.id, status=t.status, step=t.step, error=t.error, entrance=t.entrance, job=JobOut.model_validate(state.job),
        resume=ResumeOut.model_validate(state.resume), version=VersionOut.model_validate(state.version),
        result_version_id=t.result_version_id, edits=[EditOut.model_validate(e) for e in state.edits], before=before, after=after)


@router.get("")
def list_tailorings(user: User, db: Db) -> list[TailoringSummary]:
    return tailoring_summaries(db, user.id)


@router.post("", status_code=201)
def start_tailoring(data: NewTailoring, user: User, db: Db, ai: Ai, request: Request, background: BackgroundTasks) -> TailoringOut:
    started = tailoring.start(db, ai, user.id, data.resume_id, data.job_id, "site")
    reply = show(tailoring.load(db, user.id, started.id))
    background.add_task(tailoring.run, request.app.state.sessions, ai, user.id, started.id)
    return reply


@router.get("/{tailoring_id}")
def get_tailoring(tailoring_id: UUID, user: User, db: Db) -> TailoringOut:
    return show(tailoring.load(db, user.id, tailoring_id))


@router.post("/{tailoring_id}/edits/{edit_id}/decision")
def decide(tailoring_id: UUID, edit_id: UUID, data: Decision, user: User, db: Db) -> TailoringOut:
    state = tailoring.load(db, user.id, tailoring_id, lock=True)
    tailoring.decide(db, state, edit_id, data.decision)
    return show(state)


@router.post("/{tailoring_id}/edits/{edit_id}/confirm")
def confirm_claim(tailoring_id: UUID, edit_id: UUID, user: User, db: Db) -> TailoringOut:
    state = tailoring.load(db, user.id, tailoring_id, lock=True)
    tailoring.confirm_claim(db, state, edit_id)
    return show(state)


@router.put("/{tailoring_id}/edits/{edit_id}")
def rewrite(tailoring_id: UUID, edit_id: UUID, data: Wording, user: User, db: Db, ai: Ai) -> TailoringOut:
    state = tailoring.load(db, user.id, tailoring_id, lock=True)
    tailoring.rewrite(db, ai, state, edit_id, data.new_text)
    return show(state)


@router.post("/{tailoring_id}/finish", status_code=201)
def finish(tailoring_id: UUID, user: User, db: Db) -> VersionOut:
    return VersionOut.model_validate(tailoring.finish(db, tailoring.load(db, user.id, tailoring_id, lock=True)))


@router.get("/{tailoring_id}/preview.pdf")
def preview(tailoring_id: UUID, user: User, db: Db, documents: Docs) -> Response:
    state = tailoring.load(db, user.id, tailoring_id)
    return file_response(resumes.export(documents, tailoring.preview(state), "pdf"), "pdf", state.resume.name, inline=True)


@router.get("/{tailoring_id}/messages")
def list_messages(tailoring_id: UUID, user: User, db: Db) -> list[MessageOut]:
    tailoring.load(db, user.id, tailoring_id)
    return [MessageOut.model_validate(m) for m in assistant.messages(db, user.id, tailoring_id)]


@router.post("/{tailoring_id}/messages", status_code=201)
def ask(tailoring_id: UUID, data: Question, user: User, db: Db, ai: Ai) -> MessageOut:
    return MessageOut.model_validate(assistant.ask(db, ai, user.id, tailoring_id, data.content))
