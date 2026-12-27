"""What the API sends back. The website's types are generated from these."""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.services.fields import ResumeFields
from app.services.jobs import Status
from app.services.score import Requirement, Score


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Me(BaseModel):
    email: str
    display_name: str | None
    local_mode: bool
    ai_connected: bool
    ai_model: str | None
    tailorings_used: int
    tailorings_limit: int
    messages_used: int
    messages_limit: int
    resets_at: datetime
    connector_url: str


class ConnectorToken(BaseModel):
    token: str


class JobOut(Out):
    id: UUID
    title: str
    company: str
    location: str
    description: str
    apply_url: str | None
    status: Status
    applied_on: date | None
    notes: str
    submitted_version_id: UUID | None
    revision: int
    created_at: datetime
    requirements: list[Requirement] | None


class EventOut(Out):
    id: UUID
    from_status: Status | None
    to_status: Status
    created_at: datetime


class VersionOut(Out):
    id: UUID
    resume_id: UUID
    number: int
    template: str | None
    job_id: UUID | None
    created_at: datetime


class JobVersion(VersionOut):
    resume_name: str


class TailoringSummary(BaseModel):
    id: UUID
    job_id: UUID
    resume_id: UUID
    resume_name: str
    job_title: str
    company: str
    status: Literal["running", "ready", "failed"]
    saved: bool
    created_at: datetime


class JobDetail(BaseModel):
    job: JobOut
    history: list[EventOut]
    versions: list[JobVersion]
    tailorings: list[TailoringSummary]


class ResumeOut(Out):
    id: UUID
    name: str
    source_format: Literal["tex", "pdf", "docx"]
    file_name: str
    confirmed: bool
    created_at: datetime


class PieceOut(Out):
    id: str
    section: str
    kind: str
    text: str


class ImportCheck(BaseModel):
    lines: list[str]
    fields: ResumeFields
    left_out: list[str]
    sorted_by: Literal["ai", "rules"]


class ResumeDetail(BaseModel):
    resume: ResumeOut
    versions: list[VersionOut]
    pieces: list[PieceOut]
    check: ImportCheck | None


class TemplateOut(Out):
    id: str
    name: str
    description: str


class FactOut(Out):
    id: UUID
    text: str
    created_at: datetime


class EditOut(Out):
    id: UUID
    piece_id: str
    old_text: str
    new_text: str
    reason: str
    requirement: str | None
    author: Literal["ai", "rules", "assistant", "connector", "person"]
    check_status: Literal["passed", "unverified", "flagged", "confirmed"]
    claims: list[str]
    decision: Literal["pending", "accepted", "rejected"]


class MatchOut(Out):
    version: VersionOut
    estimate: bool
    score: Score


class TailoringOut(BaseModel):
    id: UUID
    status: Literal["running", "ready", "failed"]
    step: Literal["reading", "writing", "checking", "done"]
    error: str | None
    entrance: Literal["site", "connector"]
    job: JobOut
    resume: ResumeOut
    version: VersionOut
    result_version_id: UUID | None
    edits: list[EditOut]
    before: Score
    after: Score


class MessageOut(Out):
    id: UUID
    role: Literal["user", "assistant"]
    content: str
    created_at: datetime
