import base64
from datetime import date, datetime
from uuid import UUID

from fastapi import APIRouter
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy import select

from app.api.deps import Config
from app.api.schemas import ConnectorToken, Me
from app.core.auth import CONNECTOR, SITE, Db, User, local_token
from app.core.errors import NotFound
from app.db.models import Base, Owned, Profile
from app.services import limits

router = APIRouter(tags=["Account"])
public = APIRouter(tags=["Local sign-in"])


@public.post("/local/sign-in")
def local_sign_in(config: Config) -> ConnectorToken:
    """Signs in as a made-up person. Only exists while the app runs on this computer without Supabase."""
    if config.auth_mode != "local":
        raise NotFound("We couldn't find that.")
    return ConnectorToken(token=local_token(config, SITE, days=7))


@router.get("/me")
def me(user: User, db: Db, config: Config) -> Me:
    return Me(
        email=user.email, display_name=user.name, local_mode=config.auth_mode == "local", ai_connected=config.ai_enabled,
        ai_model=config.ai_model, tailorings_used=limits.used_today(db, user.id, "tailoring"), tailorings_limit=config.daily_tailorings,
        messages_used=limits.used_today(db, user.id, "message"), messages_limit=config.daily_messages, resets_at=limits.resets_at(),
        connector_url=f"{config.site_url.rstrip('/')}/mcp")


@router.post("/me/connector-token")
def connector_token(user: User, config: Config) -> ConnectorToken:
    """With Supabase, connected apps sign in by themselves and never need this."""
    if config.auth_mode != "local":
        raise NotFound("We couldn't find that.")
    claims = {"sub": str(user.id), "email": user.email, "name": user.name}
    return ConnectorToken(token=local_token(config, CONNECTOR, days=30, user=claims))


def _value(value):
    if isinstance(value, bytes):
        return base64.b64encode(value).decode()
    return str(value) if isinstance(value, UUID | date | datetime) else value


@router.get("/me/data")
def download_data(user: User, db: Db) -> JSONResponse:
    """Everything the person owns, one list per kind of record."""
    data = {"profile": [db.get(Profile, user.id)]}
    for mapper in Base.registry.mappers:
        if issubclass(mapper.class_, Owned):
            rows = db.scalars(select(mapper.class_).where(mapper.class_.owner_id == user.id).order_by(mapper.class_.created_at))
            data[mapper.class_.__tablename__] = list(rows)
    content = {name: [{c.name: _value(getattr(row, c.name)) for c in row.__table__.columns} for row in rows]
               for name, rows in data.items()}
    return JSONResponse(jsonable_encoder(content), headers={
        "Content-Disposition": 'attachment; filename="resume-forge-data.json"', "Cache-Control": "private, no-store"})


@router.delete("/me", status_code=204)
def delete_account(user: User, db: Db) -> None:
    """Removes every record. The sign-in itself belongs to Google or Supabase."""
    db.delete(db.get(Profile, user.id))
    db.commit()
