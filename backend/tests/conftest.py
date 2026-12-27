import json
import os
from pathlib import Path

import httpx
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.core.auth import CONNECTOR, LOCAL_USER, SITE, local_token
from app.core.config import Settings
from app.main import create_app
from app.services.jobpage import PageReader

DATA = Path(__file__).parent / "data"
SECRET = "test-secret-that-is-long-enough-to-use"
OTHER = {"sub": "00000000-0000-4000-8000-000000000002", "email": "sam@example.com", "name": "Sam"}
POSTING = """We're hiring a backend engineer.
Requirements
Strong Python and SQL. Experience running Kubernetes in production.
Nice to have
Terraform and healthcare compliance experience."""
WORD_LINES = [
    ("Alex Rivera", "text"), ("Backend Engineer", "text"), ("alex@example.com | 555-010-0199", "text"),
    ("Summary", "heading"), ("Backend engineer who builds dependable services for finance teams.", "text"),
    ("Experience", "heading"), ("Backend Engineer, Northwind Payments", "text"), ("Austin, TX  June 2021 – Present", "text"),
    ("Built Python APIs that process 20,000 invoices a day", "bullet"),
    ("Helped move reports to K8s, cutting run time by 30%", "bullet"),
    ("Skills", "heading"), ("Java, Python, SQL, Docker, K8s", "text")]


@pytest.fixture(scope="session")
def database_url():
    """Uses TEST_DATABASE_URL when set. Its app schema is emptied, so never point it at real data."""
    if url := os.environ.get("TEST_DATABASE_URL"):
        yield url
        return
    from testcontainers.postgres import PostgresContainer

    with PostgresContainer("postgres:17", driver=None) as postgres:
        yield postgres.get_connection_url()


@pytest.fixture(scope="session")
def engine(database_url):
    config = Config(Path(__file__).parent.parent / "alembic.ini")
    url = Settings(_env_file=None, database_url=database_url, auth_mode="local", local_auth_secret=SECRET).sqlalchemy_url
    config.set_main_option("sqlalchemy.url", url)
    engine = create_engine(url)
    with engine.begin() as db:
        db.execute(text("drop schema if exists app cascade"))
    command.upgrade(config, "head")
    command.downgrade(config, "base")  # the way back works too
    command.upgrade(config, "head")
    return engine


class FakeAI:
    """Answers with whatever the test queued, and keeps what it was asked."""

    def __init__(self):
        self.replies, self.requests = [], []

    def say(self, content=None, cost=0.001, **message):
        content = json.dumps(content) if isinstance(content, dict) else content
        self.replies.append(httpx.Response(200, json={
            "choices": [{"message": {"role": "assistant", "content": content, **message}}],
            "usage": {"prompt_tokens": 10, "completion_tokens": 5, "cost": cost}}))

    def fail(self, status=400):
        self.replies.append(httpx.Response(status))

    def __call__(self, request):
        self.requests.append(json.loads(request.content))
        assert self.replies, "The app called the AI more often than the test expected"
        return self.replies.pop(0)


def documents(request: httpx.Request) -> httpx.Response:
    if request.url.path == "/extract":
        return httpx.Response(200, json={"lines": [{"text": t, "style": s} for t, s in WORD_LINES]})
    source = json.loads(request.content)["source"]
    if "BROKEN" in source:
        return httpx.Response(422, json={"detail": {"message": "Undefined control sequence", "line": 7}})
    return httpx.Response(200, content=b"%PDF-" + source.encode())


@pytest.fixture
def ai():
    return FakeAI()


@pytest.fixture
def make_client(engine, database_url, ai):
    clients = []

    def make(user=LOCAL_USER, pages=None, **options):
        settings = Settings(_env_file=None, **{"database_url": database_url, "auth_mode": "local", "local_auth_secret": SECRET,
                                               "ai_base_url": "http://ai.test/v1", **options})
        app = create_app(settings, ai_transport=httpx.MockTransport(ai), pages=pages or PageReader(resolve=lambda host: []),
                         documents_transport=httpx.MockTransport(documents))
        client = TestClient(app, base_url="http://localhost:8080",
                            headers={"Authorization": f"Bearer {local_token(settings, SITE, 1, user)}"})
        client.connector_token = local_token(settings, CONNECTOR, 1, user)
        client.__enter__()
        clients.append(client)
        return client

    with engine.begin() as db:
        db.execute(text("truncate app.profiles, app.usage, app.daily_uses cascade"))
    yield make
    for client in clients:
        client.__exit__(None, None, None)


@pytest.fixture
def client(make_client):
    """The app with no AI connected."""
    return make_client()


@pytest.fixture
def other(make_client, client):
    """A second person using the same app."""
    return make_client(OTHER)


def add_job(client, **values) -> dict:
    response = client.post("/api/v1/jobs", json={"title": "Backend Engineer", "company": "Acme", "description": POSTING, **values})
    assert response.status_code == 201, response.text
    return response.json()


def add_resume(client, name="resume.tex", data: bytes | None = None) -> dict:
    data = (DATA / "resume.tex").read_bytes() if data is None else data
    response = client.post("/api/v1/resumes", files={"file": (name, data)})
    assert response.status_code == 201, response.text
    return response.json()


def tailor(client, resume=None, job=None) -> dict:
    resume, job = resume or add_resume(client), job or add_job(client)
    started = client.post("/api/v1/tailorings", json={"resume_id": resume["id"], "job_id": job["id"]})
    assert started.status_code == 201, started.text
    assert started.json()["status"] == "running"
    return client.get(f"/api/v1/tailorings/{started.json()['id']}").json()  # the test client waits for background work
