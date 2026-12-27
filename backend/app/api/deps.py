from typing import Annotated

from fastapi import Depends, Request

from app.core.config import Settings
from app.services.ai import AI
from app.services.documents import Documents
from app.services.jobpage import PageReader


def _settings(request: Request) -> Settings:
    return request.app.state.settings


def _ai(request: Request) -> AI:
    return request.app.state.ai


def _documents(request: Request) -> Documents:
    return request.app.state.documents


def _pages(request: Request) -> PageReader:
    return request.app.state.pages


Config = Annotated[Settings, Depends(_settings)]
Ai = Annotated[AI, Depends(_ai)]
Docs = Annotated[Documents, Depends(_documents)]
Pages = Annotated[PageReader, Depends(_pages)]
