"""Talks to the isolated documents service, the only place uploads are opened and LaTeX is run."""

import httpx

from app.core.config import Settings
from app.core.errors import Invalid, Unavailable


class Documents:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        self.http = httpx.Client(base_url=settings.documents_url, timeout=60, transport=transport)

    def _post(self, path: str, **request) -> httpx.Response:
        try:
            response = self.http.post(path, **request)
        except httpx.HTTPError as error:
            raise Unavailable("The document service isn't responding. Please try again.") from error
        if response.status_code == 422:
            detail = response.json().get("detail")
            detail = detail if isinstance(detail, dict) else {"message": "We couldn't read that file."}
            raise Invalid(detail["message"], line=detail.get("line"))
        if response.is_error:
            raise Unavailable("The document service isn't responding. Please try again.")
        return response

    def extract(self, name: str, data: bytes) -> list[dict]:
        return self._post("/extract", files={"file": (name, data)}).json()["lines"]

    def pdf(self, source: str) -> bytes:
        return self._post("/pdf", json={"source": source}).content
