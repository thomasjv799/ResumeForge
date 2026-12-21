from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.api import account, jobs, resumes, tailorings
from app.core.auth import TokenVerifier
from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.db.session import make_sessions
from app.mcp import build_connector, connector_app
from app.services.ai import AI
from app.services.documents import Documents
from app.services.jobpage import PageReader
from app.services.tailoring import fail_interrupted


def create_app(settings: Settings | None = None, *, verifier: TokenVerifier | None = None, pages: PageReader | None = None,
               ai_transport: httpx.BaseTransport | None = None, documents_transport: httpx.BaseTransport | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        with app.state.sessions() as db:
            fail_interrupted(db)
        async with connector.session_manager.run():
            yield

    app = FastAPI(title="Resume Forge", version="0.2.0", lifespan=lifespan)
    app.state.settings = settings
    app.state.sessions = make_sessions(settings.sqlalchemy_url)
    app.state.verifier = verifier or TokenVerifier(settings)
    app.state.ai = AI(settings, ai_transport)
    app.state.documents = Documents(settings, documents_transport)
    app.state.pages = pages or PageReader()

    @app.exception_handler(AppError)
    def expected(request: Request, error: AppError) -> JSONResponse:
        headers = {"WWW-Authenticate": "Bearer"} if error.status == 401 else None
        return JSONResponse({"detail": error.message, **error.extra}, error.status, headers)

    @app.exception_handler(RequestValidationError)
    def invalid(request: Request, error: RequestValidationError) -> JSONResponse:
        # The default reply repeats what was sent, which could be resume text.
        problems = [f"{e['loc'][-1]}: {e['msg'].removeprefix('Value error, ')}" for e in error.errors()]
        return JSONResponse({"detail": "; ".join(problems)}, 422)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(account.public, prefix="/api/v1")
    for module in (account, jobs, resumes, tailorings):
        app.include_router(module.router, prefix="/api/v1")

    connector = build_connector(app)
    app.mount("/", connector_app(app, connector))  # serves /mcp and its sign-in details
    return app
