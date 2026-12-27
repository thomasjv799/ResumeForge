"""Works out who is calling. Tokens come from Supabase, or from this app itself in local mode."""

import time
from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import AppError, Unavailable
from app.db.session import get_db

SITE, CONNECTOR = "site", "connector"
LOCAL_ISSUER = "resume-forge-local"
LOCAL_USER = {"sub": "00000000-0000-4000-8000-000000000001", "email": "alex@example.com", "name": "Alex Rivera"}


class NotSignedIn(AppError):
    status = 401


@dataclass(frozen=True)
class CurrentUser:
    id: UUID
    email: str
    name: str | None


class TokenVerifier:
    def __init__(self, settings: Settings, keys: jwt.PyJWKClient | None = None):
        self.settings = settings
        if settings.auth_mode == "supabase":
            self.issuer = f"{settings.supabase_url.rstrip('/')}/auth/v1"
            self.keys = keys or jwt.PyJWKClient(f"{self.issuer}/.well-known/jwks.json", lifespan=600, timeout=5)

    def verify(self, token: str, entrance: str = SITE) -> CurrentUser:
        """A token for the connector never works on the website's API, and the other way round."""
        try:
            claims = self._local(token, entrance) if self.settings.auth_mode == "local" \
                else self._supabase(token, entrance)
            return CurrentUser(UUID(claims["sub"]), claims["email"], claims.get("name"))
        except jwt.PyJWKClientConnectionError as error:
            raise Unavailable("Sign-in is temporarily unavailable. Please try again.") from error
        except (jwt.PyJWTError, ValueError, KeyError, TypeError) as error:
            raise NotSignedIn("Please sign in.") from error

    def _local(self, token: str, entrance: str) -> dict:
        return jwt.decode(token, self.settings.local_auth_secret, algorithms=["HS256"], issuer=LOCAL_ISSUER,
                          audience=entrance, options={"require": ["exp", "iss", "aud", "sub", "email"]})

    def _supabase(self, token: str, entrance: str) -> dict:
        key = self.keys.get_signing_key_from_jwt(token).key
        claims = jwt.decode(token, key, algorithms=["ES256", "RS256"], issuer=self.issuer,
                            audience="authenticated", options={"require": ["exp", "iss", "aud", "sub", "email"]})
        # Supabase adds client_id to tokens it gives to connected apps.
        if ("client_id" in claims) != (entrance == CONNECTOR):
            raise jwt.InvalidTokenError("wrong entrance")
        name = (claims.get("user_metadata") or {}).get("full_name")
        return {**claims, "name": name}


def local_token(settings: Settings, entrance: str, days: int, user: dict | None = None) -> str:
    now = int(time.time())
    return jwt.encode({**(user or LOCAL_USER), "iss": LOCAL_ISSUER, "aud": entrance, "iat": now,
                       "exp": now + days * 86400}, settings.local_auth_secret, algorithm="HS256")


bearer = HTTPBearer(auto_error=False)


def current_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    db: Annotated[Session, Depends(get_db)],
) -> CurrentUser:
    from app.services.profiles import ensure_profile

    if credentials is None:
        raise NotSignedIn("Please sign in.")
    user = request.app.state.verifier.verify(credentials.credentials)
    ensure_profile(db, user)
    return user


User = Annotated[CurrentUser, Depends(current_user)]
Db = Annotated[Session, Depends(get_db)]
