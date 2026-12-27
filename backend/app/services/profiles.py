from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.auth import CurrentUser
from app.core.errors import NotFound
from app.db.models import Base, Profile


def ensure_profile(db: Session, user: CurrentUser) -> None:
    """Safe when a new person's first two requests arrive together."""
    known = db.get(Profile, user.id)
    if known and (known.email, known.display_name) == (user.email, user.name):
        return
    values = {"email": user.email, "display_name": user.name}
    db.execute(insert(Profile).values(id=user.id, **values).on_conflict_do_update(index_elements=["id"], set_=values))
    db.commit()


def owned[T: Base](db: Session, model: type[T], owner: UUID, record_id: UUID, *, lock: bool = False) -> T:
    """The one way to load a record by id. Someone else's record looks like it doesn't exist."""
    query = select(model).where(model.id == record_id, model.owner_id == owner)
    record = db.scalar(query.with_for_update() if lock else query)
    if record is None:
        raise NotFound("We couldn't find that.")
    return record
