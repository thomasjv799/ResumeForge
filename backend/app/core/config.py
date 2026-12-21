from functools import lru_cache
from typing import Literal
from urllib.parse import urlparse

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

THIS_COMPUTER = {"localhost", "127.0.0.1", "::1"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", env_ignore_empty=True)

    database_url: str
    documents_url: str = "http://localhost:8001"
    site_url: str = "http://localhost:8080"

    # "local" signs in as a made-up person, for trying the app before Supabase is set up.
    auth_mode: Literal["local", "supabase"] = "supabase"
    supabase_url: str | None = None
    local_auth_secret: str | None = None

    # Any OpenAI-compatible address. AI counts as connected when a model is named.
    ai_base_url: str = "https://openrouter.ai/api/v1"
    ai_api_key: str | None = None
    ai_model: str | None = None
    ai_check_model: str | None = None
    ai_timeout_seconds: float = 120

    daily_tailorings: int = 5
    daily_messages: int = 30
    monthly_ai_budget_usd: float = 20

    @model_validator(mode="after")
    def check(self) -> "Settings":
        if self.auth_mode == "supabase" and not self.supabase_url:
            raise ValueError("SUPABASE_URL is required when AUTH_MODE is supabase")
        if self.auth_mode == "local":
            if urlparse(self.site_url).hostname not in THIS_COMPUTER:
                raise ValueError("AUTH_MODE=local only works when SITE_URL is on this computer")
            if not self.local_auth_secret or len(self.local_auth_secret) < 32:
                raise ValueError("LOCAL_AUTH_SECRET of at least 32 characters is required when AUTH_MODE is local")
        if self.ai_model and self.uses_openrouter and not self.ai_api_key:
            raise ValueError("AI_API_KEY is required to use OpenRouter")
        return self

    @property
    def uses_openrouter(self) -> bool:
        return (urlparse(self.ai_base_url).hostname or "").endswith("openrouter.ai")

    @property
    def ai_enabled(self) -> bool:
        return bool(self.ai_model)

    @property
    def sqlalchemy_url(self) -> str:
        # Supabase and most hosts hand out postgresql:// or postgres:// addresses.
        scheme, rest = self.database_url.split("://", 1)
        return f"postgresql+psycopg://{rest}" if scheme in {"postgres", "postgresql"} else self.database_url


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
