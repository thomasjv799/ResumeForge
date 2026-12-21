from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import LimitReached
from app.db.models import ChatMessage, Tailoring


def today() -> datetime:
    return datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)


def resets_at() -> datetime:
    return today() + timedelta(days=1)


def one_at_a_time(db: Session, owner: UUID) -> None:
    """Held until the next commit, so requests sent together are counted one by one."""
    db.execute(text("select pg_advisory_xact_lock(hashtextextended(:owner, 0))"), {"owner": str(owner)})


def tailorings_today(db: Session, owner: UUID) -> int:
    return db.scalar(select(func.count()).select_from(Tailoring).where(
        Tailoring.owner_id == owner, Tailoring.created_at >= today(), Tailoring.status != "failed")) or 0


def messages_today(db: Session, owner: UUID) -> int:
    return db.scalar(select(func.count()).select_from(ChatMessage).where(
        ChatMessage.owner_id == owner, ChatMessage.created_at >= today(), ChatMessage.role == "user")) or 0


def check_tailorings(db: Session, settings: Settings, owner: UUID) -> None:
    if tailorings_today(db, owner) >= settings.daily_tailorings:
        raise LimitReached(f"You've used today's {settings.daily_tailorings} tailorings. "
                           "You can still review and export your work.", resets_at=resets_at().isoformat())


def check_messages(db: Session, settings: Settings, owner: UUID) -> None:
    if messages_today(db, owner) >= settings.daily_messages:
        raise LimitReached(f"You've used today's {settings.daily_messages} assistant messages.",
                           resets_at=resets_at().isoformat())
