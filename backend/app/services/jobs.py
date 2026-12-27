"""Saved jobs and how each application is going."""

from datetime import date
from typing import Literal, get_args
from urllib.parse import urlparse
from uuid import UUID

from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, Invalid
from app.db.models import Job, ResumeVersion, StatusEvent, now
from app.services.profiles import owned
from app.services.score import Requirement

Status = Literal["saved", "preparing", "ready", "applied", "interviewing", "selected", "rejected", "withdrawn"]
STATUSES = get_args(Status)


class JobInput(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    company: str = Field(min_length=1, max_length=200)
    location: str = Field("", max_length=200)
    description: str = Field("", max_length=50_000)
    apply_url: str | None = Field(None, max_length=2048)

    @field_validator("title", "company", "location", mode="before")
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("apply_url", mode="before")
    @classmethod
    def web_link(cls, value):
        if not value or not str(value).strip():
            return None
        value = str(value).strip()
        parts = urlparse(value)
        if parts.scheme not in {"http", "https"} or not parts.hostname or parts.username or parts.password:
            raise ValueError("Use a link that starts with http:// or https://")
        return value


class ApplicationUpdate(BaseModel):
    revision: int
    status: Status
    applied_on: date | None = None
    notes: str = Field("", max_length=10_000)
    submitted_version_id: UUID | None = None


def create(db: Session, owner: UUID, data: JobInput) -> Job:
    job = Job(owner_id=owner, **data.model_dump())
    db.add(job)
    db.flush()
    db.add(StatusEvent(owner_id=owner, job_id=job.id, to_status=job.status))
    db.commit()
    return job


def all_jobs(db: Session, owner: UUID) -> list[Job]:
    return list(db.scalars(select(Job).where(Job.owner_id == owner).order_by(Job.created_at.desc(), Job.id)))


def history(db: Session, job: Job) -> list[StatusEvent]:
    return list(db.scalars(select(StatusEvent).where(StatusEvent.job_id == job.id).order_by(StatusEvent.created_at)))


def update_application(db: Session, owner: UUID, job_id: UUID, change: ApplicationUpdate) -> Job:
    job = owned(db, Job, owner, job_id, lock=True)
    if job.revision != change.revision:
        raise Conflict("This job changed somewhere else. Refresh to see the latest version.")
    if change.status == "applied" and not change.applied_on:
        raise Invalid("Add the date you applied.")
    if change.submitted_version_id:
        owned(db, ResumeVersion, owner, change.submitted_version_id)
    if job.status != change.status:
        db.add(StatusEvent(owner_id=owner, job_id=job.id, from_status=job.status, to_status=change.status))
    job.status, job.applied_on, job.notes = change.status, change.applied_on, change.notes
    job.submitted_version_id = change.submitted_version_id
    _touch(job)
    db.commit()
    return job


def edit(db: Session, owner: UUID, job_id: UUID, data: JobInput, revision: int) -> Job:
    job = owned(db, Job, owner, job_id, lock=True)
    if job.revision != revision:
        raise Conflict("This job changed somewhere else. Refresh to see the latest version.")
    if data.description != job.description:
        job.requirements = None  # they came from the old text
    for key, value in data.model_dump().items():
        setattr(job, key, value)
    _touch(job)
    db.commit()
    return job


def set_requirements(db: Session, owner: UUID, job_id: UUID, requirements: list[Requirement]) -> Job:
    job = owned(db, Job, owner, job_id, lock=True)
    job.requirements = [item.model_dump() for item in requirements]
    _touch(job)
    db.commit()
    return job


def requirements(job: Job) -> list[Requirement]:
    return [Requirement.model_validate(item) for item in job.requirements or []]


def delete(db: Session, owner: UUID, job_id: UUID) -> None:
    db.delete(owned(db, Job, owner, job_id))
    db.commit()


def _touch(job: Job) -> None:
    job.revision += 1
    job.updated_at = now()
