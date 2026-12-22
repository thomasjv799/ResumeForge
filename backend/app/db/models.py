from datetime import UTC, date, datetime
from uuid import UUID, uuid4

from sqlalchemy import DateTime, ForeignKey, Index, MetaData, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    metadata = MetaData(schema="app", naming_convention={
        "ix": "ix_%(table_name)s_%(column_0_name)s", "uq": "uq_%(table_name)s_%(column_0_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s", "pk": "pk_%(table_name)s"})
    type_annotation_map = {datetime: DateTime(timezone=True), dict: JSONB, list: JSONB, str: Text}


class Profile(Base):
    __tablename__ = "profiles"
    id: Mapped[UUID] = mapped_column(primary_key=True)
    email: Mapped[str]
    display_name: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(default=now)


class Owned:
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("app.profiles.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(default=now)


class Resume(Owned, Base):
    __tablename__ = "resumes"
    name: Mapped[str]
    source_format: Mapped[str] = mapped_column(String(8))  # tex, pdf, docx
    file_name: Mapped[str]
    original: Mapped[bytes]
    extracted: Mapped[list | None]  # lines read from a PDF or Word file
    sorted_by: Mapped[str | None] = mapped_column(String(8))  # ai, rules
    confirmed: Mapped[bool] = mapped_column(default=False)


class ResumeVersion(Owned, Base):
    """Never changed after it is made. A new edit makes a new version."""

    __tablename__ = "resume_versions"
    __table_args__ = (UniqueConstraint("resume_id", "number"),)
    resume_id: Mapped[UUID] = mapped_column(ForeignKey("app.resumes.id", ondelete="CASCADE"), index=True)
    parent_id: Mapped[UUID | None] = mapped_column(ForeignKey("app.resume_versions.id", ondelete="SET NULL"))
    job_id: Mapped[UUID | None] = mapped_column(ForeignKey("app.jobs.id", ondelete="SET NULL", use_alter=True))
    number: Mapped[int]
    source: Mapped[str | None]  # LaTeX resumes
    fields: Mapped[dict | None]  # PDF and Word resumes
    template: Mapped[str | None] = mapped_column(String(16))


class Fact(Owned, Base):
    __tablename__ = "facts"
    text: Mapped[str]


class Job(Owned, Base):
    __tablename__ = "jobs"
    title: Mapped[str]
    company: Mapped[str]
    location: Mapped[str] = mapped_column(default="")
    description: Mapped[str] = mapped_column(default="")
    apply_url: Mapped[str | None]
    requirements: Mapped[list | None]
    status: Mapped[str] = mapped_column(String(16), default="saved")
    applied_on: Mapped[date | None]
    notes: Mapped[str] = mapped_column(default="")
    submitted_version_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("app.resume_versions.id", ondelete="SET NULL"))
    revision: Mapped[int] = mapped_column(default=0)
    updated_at: Mapped[datetime] = mapped_column(default=now)


class StatusEvent(Owned, Base):
    __tablename__ = "status_events"
    job_id: Mapped[UUID] = mapped_column(ForeignKey("app.jobs.id", ondelete="CASCADE"), index=True)
    from_status: Mapped[str | None] = mapped_column(String(16))
    to_status: Mapped[str] = mapped_column(String(16))


class Tailoring(Owned, Base):
    __tablename__ = "tailorings"
    __table_args__ = (Index("ix_tailorings_owner_created", "owner_id", "created_at"),)
    version_id: Mapped[UUID] = mapped_column(ForeignKey("app.resume_versions.id", ondelete="CASCADE"))
    job_id: Mapped[UUID] = mapped_column(ForeignKey("app.jobs.id", ondelete="CASCADE"), index=True)
    entrance: Mapped[str] = mapped_column(String(16))  # site, connector
    status: Mapped[str] = mapped_column(String(16), default="running")  # running, ready, failed
    step: Mapped[str] = mapped_column(String(16), default="reading")  # reading, writing, checking, done
    error: Mapped[str | None]
    result_version_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("app.resume_versions.id", ondelete="SET NULL"))


class Edit(Owned, Base):
    __tablename__ = "edits"
    tailoring_id: Mapped[UUID] = mapped_column(ForeignKey("app.tailorings.id", ondelete="CASCADE"), index=True)
    piece_id: Mapped[str]
    old_text: Mapped[str]
    new_text: Mapped[str]
    reason: Mapped[str] = mapped_column(default="")
    requirement: Mapped[str | None]
    author: Mapped[str] = mapped_column(String(16))  # ai, rules, assistant, connector, person
    check_status: Mapped[str] = mapped_column(String(16))  # passed, unverified, flagged, confirmed
    claims: Mapped[list] = mapped_column(default=list)
    decision: Mapped[str] = mapped_column(String(16), default="pending")  # pending, accepted, rejected


class ChatMessage(Owned, Base):
    __tablename__ = "chat_messages"
    tailoring_id: Mapped[UUID] = mapped_column(ForeignKey("app.tailorings.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(16))  # user, assistant
    content: Mapped[str]


class Usage(Base):
    """Spending. Kept when an account is deleted, without saying whose it was, so the monthly cap holds."""

    __tablename__ = "usage"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID | None] = mapped_column(ForeignKey("app.profiles.id", ondelete="SET NULL"), index=True)
    created_at: Mapped[datetime] = mapped_column(default=now, index=True)
    feature: Mapped[str] = mapped_column(String(24))
    model: Mapped[str]
    tokens_in: Mapped[int] = mapped_column(default=0)
    tokens_out: Mapped[int] = mapped_column(default=0)
    cost_usd: Mapped[float] = mapped_column(default=0)


class DailyUse(Base):
    """What counts towards the daily limits. Kept apart from the work, so deleting work or an account doesn't reset them.

    Rows go after two days. `person` is a hash, so it names nobody once an account is gone.
    """

    __tablename__ = "daily_uses"
    person: Mapped[str] = mapped_column(String(64), primary_key=True)
    day: Mapped[date] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(16), primary_key=True)  # tailoring, message
    used: Mapped[int] = mapped_column(default=0)
