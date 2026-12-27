"""Writes openapi.json, which the website's types are generated from."""

import json
from pathlib import Path

from app.core.config import Settings
from app.main import create_app

settings = Settings(_env_file=None, database_url="postgresql://unused/unused", auth_mode="local",
                    site_url="http://localhost:8080", local_auth_secret="x" * 32, ai_model=None)
target = Path(__file__).parent.parent / "openapi.json"
target.write_text(json.dumps(create_app(settings).openapi(), indent=2) + "\n")
