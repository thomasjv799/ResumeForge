"""Calls the AI service. Every call is checked against the spending cap first and recorded afterwards."""

import json
import logging
import time
from datetime import UTC, datetime
from uuid import UUID

import httpx
from pydantic import BaseModel, ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import LimitReached, Unavailable
from app.db.models import Usage

log = logging.getLogger(__name__)
FAILED = "The AI service didn't answer properly. Please try again."


class AI:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        self.settings = settings
        self.http = httpx.Client(transport=transport, timeout=settings.ai_timeout_seconds)

    @property
    def enabled(self) -> bool:
        return self.settings.ai_enabled

    def check_budget(self, db: Session) -> None:
        start = datetime.now(UTC).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        spent = db.scalar(select(func.coalesce(func.sum(Usage.cost_usd), 0)).where(Usage.created_at >= start))
        if spent >= self.settings.monthly_ai_budget_usd:
            raise LimitReached("AI features are paused until next month. You can still review and export your work.")

    def chat(self, db: Session, owner: UUID, feature: str, messages: list[dict], *, schema: type[BaseModel] | None = None,
             tools: list[dict] | None = None, model: str | None = None, max_tokens: int = 6000) -> dict:
        """One request, retried twice when the service is busy. Returns the reply message."""
        if not self.enabled:
            raise Unavailable("AI isn't connected.")
        self.check_budget(db)
        model = model or self.settings.ai_model
        body: dict = {"model": model, "messages": messages, "max_tokens": max_tokens, "temperature": 0.2}
        if schema:
            body["response_format"] = {"type": "json_schema", "json_schema": {
                "name": schema.__name__, "strict": True, "schema": strict_schema(schema)}}
        if tools:
            body["tools"] = tools
        if self.settings.uses_openrouter:
            # Only providers that support what we ask for and don't keep the text.
            body["provider"] = {"require_parameters": True, "data_collection": "deny", "zdr": True}
            body["usage"] = {"include": True}
        else:
            body["reasoning_effort"] = "none"  # keeps local models quick
        headers = {"Authorization": f"Bearer {self.settings.ai_api_key}"} if self.settings.ai_api_key else {}
        for attempt in range(3):
            try:
                response = self.http.post(f"{self.settings.ai_base_url.rstrip('/')}/chat/completions", json=body,
                                          headers=headers)
                if response.status_code == 429 or response.status_code >= 500:
                    raise httpx.HTTPStatusError("busy", request=response.request, response=response)
                response.raise_for_status()
                data = response.json()
                message = data["choices"][0]["message"]
            except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as error:
                status = getattr(getattr(error, "response", None), "status_code", None)
                log.warning("AI call failed: feature=%s attempt=%d kind=%s status=%s", feature, attempt + 1,
                            type(error).__name__, status)
                if attempt == 2 or (status and 400 <= status < 500 and status != 429):
                    raise Unavailable(FAILED) from error
                time.sleep(0.5 * 2**attempt)
                continue
            usage = data.get("usage") or {}
            db.add(Usage(owner_id=owner, feature=feature, model=model, tokens_in=usage.get("prompt_tokens") or 0,
                         tokens_out=usage.get("completion_tokens") or 0, cost_usd=float(usage.get("cost") or 0)))
            db.commit()
            return message
        raise Unavailable(FAILED)

    def structured[T: BaseModel](self, db: Session, owner: UUID, feature: str, messages: list[dict], schema: type[T],
                                 **options) -> T:
        for _ in range(2):  # some providers accept a schema and still break it
            content = self.chat(db, owner, feature, messages, schema=schema, **options).get("content") or ""
            try:
                return schema.model_validate(json.loads(content[content.find("{"):content.rfind("}") + 1]))
            except (ValidationError, ValueError):
                log.warning("AI reply didn't match %s", schema.__name__)
        raise Unavailable(FAILED)


def strict_schema(model: type[BaseModel]) -> dict:
    """Strict mode wants every property required and nothing extra."""
    def walk(node):
        if isinstance(node, dict):
            node = {k: walk(v) for k, v in node.items() if k not in {"default", "title", "maxLength", "minLength",
                                                                    "maxItems", "minItems"} or not isinstance(v, str | int | list)
                    and k != "default"}
            if node.get("type") == "object" and "properties" in node:
                node["required"] = list(node["properties"])
                node["additionalProperties"] = False
            return node
        return [walk(item) for item in node] if isinstance(node, list) else node

    return walk(model.model_json_schema())
