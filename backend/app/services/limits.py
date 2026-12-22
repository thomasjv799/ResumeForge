"""Daily limits. A use is counted when work starts, and given back when it fails."""

import hashlib
from datetime import UTC, date, datetime, time, timedelta
from typing import Literal
from uuid import UUID

from sqlalchemy import delete, select, text, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import LimitReached
from app.db.models import DailyUse

Kind = Literal["tailoring", "message"]


def today() -> date:
    return datetime.now(UTC).date()


def resets_at() -> datetime:
    return datetime.combine(today() + timedelta(days=1), time(), UTC)


def _person(owner: UUID) -> str:
    return hashlib.sha256(owner.bytes).hexdigest()


def used_today(db: Session, owner: UUID, kind: Kind) -> int:
    return db.scalar(select(DailyUse.used).where(
        DailyUse.person == _person(owner), DailyUse.day == today(), DailyUse.kind == kind)) or 0


def use(db: Session, settings: Settings, owner: UUID, kind: Kind) -> date:
    """Counts one use, or refuses. The lock is held until the next commit, so requests sent together are counted one by one."""
    db.execute(text("select pg_advisory_xact_lock(hashtextextended(:owner, 0))"), {"owner": str(owner)})
    limit = settings.daily_tailorings if kind == "tailoring" else settings.daily_messages
    if used_today(db, owner, kind) >= limit:
        what = f"{limit} tailorings. You can still review and export your work." if kind == "tailoring" else f"{limit} assistant messages."
        raise LimitReached(f"You've used today's {what}", resets_at=resets_at().isoformat())
    day = today()
    db.execute(delete(DailyUse).where(DailyUse.day < day - timedelta(days=1)))
    db.execute(insert(DailyUse).values(person=_person(owner), day=day, kind=kind, used=1)
               .on_conflict_do_update(index_elements=["person", "day", "kind"], set_={"used": DailyUse.used + 1}))
    return day


def give_back(db: Session, owner: UUID, kind: Kind, day: date) -> None:
    db.execute(update(DailyUse).where(DailyUse.person == _person(owner), DailyUse.day == day, DailyUse.kind == kind,
                                      DailyUse.used > 0).values(used=DailyUse.used - 1))
