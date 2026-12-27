import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from pydantic import ValidationError

from app.core.auth import CONNECTOR, SITE, NotSignedIn, TokenVerifier
from app.core.config import Settings
from app.core.errors import Unavailable

KEY = ec.generate_private_key(ec.SECP256R1())
SUPABASE = Settings(_env_file=None, database_url="postgresql://x/x", supabase_url="https://demo.supabase.co")
CLAIMS = {"sub": "00000000-0000-4000-8000-000000000009", "email": "a@example.com", "aud": "authenticated",
          "iss": "https://demo.supabase.co/auth/v1", "exp": int(time.time()) + 600, "user_metadata": {"full_name": "Asha"}}


class Keys:
    def get_signing_key_from_jwt(self, token):
        return type("Key", (), {"key": KEY.public_key()})


def signed(**changes):
    return jwt.encode({k: v for k, v in {**CLAIMS, **changes}.items() if v is not None}, KEY, algorithm="ES256")


verifier = TokenVerifier(SUPABASE, Keys())


def test_a_supabase_token_says_who_is_calling():
    user = verifier.verify(signed())
    assert (str(user.id), user.email, user.name) == (CLAIMS["sub"], "a@example.com", "Asha")


@pytest.mark.parametrize("change", [
    {"exp": 1}, {"iss": "https://other.supabase.co/auth/v1"}, {"aud": "anon"}, {"sub": None}, {"email": None},
    {"client_id": "a-connected-app"}])
def test_bad_tokens_are_refused(change):
    with pytest.raises(NotSignedIn):
        verifier.verify(signed(**change))


def test_connector_and_site_tokens_do_not_mix():
    assert verifier.verify(signed(client_id="claude"), CONNECTOR).email == "a@example.com"
    with pytest.raises(NotSignedIn):
        verifier.verify(signed(), CONNECTOR)


def test_unsigned_and_shared_secret_tokens_are_refused():
    for algorithm, key in (("none", None), ("HS256", "x" * 32)):
        with pytest.raises(NotSignedIn):
            verifier.verify(jwt.encode(CLAIMS, key, algorithm=algorithm))


def test_unreachable_keys_are_not_a_sign_out():
    class Down:
        def get_signing_key_from_jwt(self, token):
            raise jwt.PyJWKClientConnectionError("down")

    with pytest.raises(Unavailable):
        TokenVerifier(SUPABASE, Down()).verify(signed())


@pytest.mark.parametrize(("settings", "named"), [
    ({}, "SUPABASE_URL"),
    ({"auth_mode": "local"}, "LOCAL_AUTH_SECRET"),
    ({"auth_mode": "local", "local_auth_secret": "x" * 32, "site_url": "https://resumeforge.example"}, "on this computer"),
    ({"supabase_url": "https://demo.supabase.co", "ai_model": "some/model"}, "AI_API_KEY")])
def test_a_wrong_setting_stops_the_start_and_is_named(settings, named, monkeypatch):
    for name in ("SUPABASE_URL", "AUTH_MODE", "LOCAL_AUTH_SECRET", "AI_MODEL"):
        monkeypatch.delenv(name, raising=False)
    with pytest.raises(ValidationError, match=named):
        Settings(_env_file=None, database_url="postgresql://x/x", **settings)


def test_every_route_but_health_and_local_sign_in_needs_a_token(client):
    del client.headers["Authorization"]
    open_paths = set()
    for path, methods in client.get("/openapi.json").json()["paths"].items():
        url = path.replace("{kind}", "pdf")
        for name in ("job_id", "resume_id", "version_id", "fact_id", "tailoring_id", "edit_id"):
            url = url.replace("{" + name + "}", CLAIMS["sub"])
        for method in methods:
            if client.request(method, url).status_code != 401:
                open_paths.add(path)
    assert open_paths == {"/health", "/api/v1/local/sign-in"}


def test_local_sign_in_gives_a_working_token(client):
    token = client.post("/api/v1/local/sign-in").json()["token"]
    me = client.get("/api/v1/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert me["email"] == "alex@example.com"
    assert me["local_mode"] is True


def test_local_sign_in_is_gone_with_supabase(make_client):
    client = make_client(auth_mode="supabase", supabase_url="https://demo.supabase.co")
    assert client.post("/api/v1/local/sign-in").status_code == 404
    assert client.get("/api/v1/me").status_code in {401, 503}


def test_site_tokens_do_not_open_the_connector(client):
    assert SITE != CONNECTOR
    assert client.post("/mcp", json={}).status_code == 401
