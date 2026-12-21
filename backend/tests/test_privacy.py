"""One person can never reach another's records, through the website's API or the connector."""

import asyncio
import json

import httpx2
import pytest
from mcp import Client
from mcp.client.streamable_http import streamable_http_client

from tests.conftest import POSTING, add_job, add_resume, tailor


def test_every_record_looks_missing_to_someone_else(client, other):
    tailoring = tailor(client)
    job, resume, version, edit = (tailoring["job"]["id"], tailoring["resume"]["id"], tailoring["version"]["id"],
                                  tailoring["edits"][0]["id"])
    change = {"revision": 0, "status": "saved"}
    t = f"/api/v1/tailorings/{tailoring['id']}"
    attempts = [
        ("GET", f"/api/v1/jobs/{job}", None), ("DELETE", f"/api/v1/jobs/{job}", None),
        ("PUT", f"/api/v1/jobs/{job}", {"title": "a", "company": "b", "revision": 0}),
        ("PATCH", f"/api/v1/jobs/{job}/application", change),
        ("PUT", f"/api/v1/jobs/{job}/requirements", {"requirements": []}),
        ("GET", f"/api/v1/resumes/{resume}", None), ("DELETE", f"/api/v1/resumes/{resume}", None),
        ("GET", f"/api/v1/resumes/{resume}/original", None), ("POST", f"/api/v1/resumes/{resume}/confirm", {}),
        ("POST", f"/api/v1/versions/{version}/template", {"template": "modern"}),
        *(("GET", f"/api/v1/versions/{version}/export.{kind}", None) for kind in ("pdf", "docx", "tex")),
        ("GET", t, None), ("POST", f"{t}/finish", None), ("GET", f"{t}/preview.pdf", None), ("GET", f"{t}/messages", None),
        ("POST", f"{t}/edits/{edit}/decision", {"decision": "accepted"}), ("POST", f"{t}/edits/{edit}/confirm", None),
        ("PUT", f"{t}/edits/{edit}", {"new_text": "x"}),
        ("POST", "/api/v1/tailorings", {"resume_id": resume, "job_id": job})]
    for method, url, body in attempts:
        assert other.request(method, url, json=body).status_code == 404, (method, url)
    for url in ("/api/v1/jobs", "/api/v1/resumes", "/api/v1/tailorings", "/api/v1/facts"):
        assert other.get(url).json() == []
    # A borrowed version can't be attached to someone's own job either.
    own = add_job(other)
    stolen = {"revision": 0, "status": "saved", "submitted_version_id": version}
    assert other.patch(f"/api/v1/jobs/{own['id']}/application", json=stolen).status_code == 404


def test_downloading_and_deleting_everything(client, other):
    tailor(client)
    add_job(other)
    data = client.get("/api/v1/me/data").json()
    assert {name for name, rows in data.items() if rows} == {"profile", "resumes", "resume_versions", "jobs", "status_events",
                                                             "tailorings", "edits"}
    assert client.delete("/api/v1/me").status_code == 204
    after = client.get("/api/v1/me/data").json()
    assert [name for name, rows in after.items() if rows] == ["profile"]  # signing in again starts from nothing
    assert len(other.get("/api/v1/jobs").json()) == 1


def connector(client, *calls, token=None):
    """Runs tool calls through a real MCP client. Each call may use the results so far."""
    async def session():
        transport = httpx2.ASGITransport(app=client.app)
        headers = {"Authorization": f"Bearer {token or client.connector_token}"}
        async with httpx2.AsyncClient(transport=transport, base_url="http://localhost:8080", headers=headers) as http:
            async with Client(streamable_http_client("http://localhost:8080/mcp", http_client=http)) as mcp:
                results = []
                for name, arguments in calls:
                    arguments = arguments(results) if callable(arguments) else arguments
                    result = await mcp.call_tool(name, arguments)
                    text = result.content[0].text if result.content else ""
                    structured = result.structured_content
                    if result.is_error:
                        results.append(text)
                    elif structured is not None:
                        results.append(structured.get("result", structured))
                    else:
                        results.append(json.loads(text))
                return results

    return client.portal.call(session) if client.portal else asyncio.run(session())


def test_an_ai_app_can_tailor_a_resume_but_not_accept_unchecked_edits(client):
    add_resume(client)
    better = "Helped move reports from cron jobs to Kubernetes, cutting run time by 30%"
    results = connector(
        client,
        ("list_resumes", {}),
        ("save_job", {"title": "Engineer", "company": "Acme", "description": POSTING}),
        ("start_tailoring", lambda r: {"resume_id": r[0][0]["id"], "job_id": r[1]["id"]}),
        ("propose_edits", lambda r: {"tailoring_id": r[2]["id"], "edits": [
            {"piece_id": "p3", "new_text": better, "requirement": "Kubernetes", "reason": "Same tool"},
            {"piece_id": "p2", "new_text": "Led 40 engineers at Google", "requirement": "", "reason": ""}]}),
        ("decide_edits", lambda r: {"tailoring_id": r[2]["id"], "edit_ids": [e["id"] for e in r[3]["edits"]], "decision": "accepted"}),
        ("update_application", lambda r: {"job_id": r[1]["id"], "status": "applied"}),
        ("update_application", lambda r: {"job_id": r[1]["id"], "status": "applied", "applied_on": "2026-12-20"}))
    started, proposed, decided = results[2], results[3], results[4]
    assert {"piece_id": "p3", "section": "Experience", "text": better.replace("Kubernetes", "K8s")} in started["pieces"]
    assert {e["piece_id"]: e["check"] for e in proposed["edits"]} == {"p3": "unverified", "p2": "flagged"}
    assert len(decided["refused"]) == 2
    assert all(e["decision"] == "pending" for e in decided["edits"])
    assert "date" in results[5]
    assert results[6]["status"] == "applied"


def test_an_edit_that_passed_both_checks_can_be_accepted_and_saved(make_client, ai):
    client = make_client(ai_model="test")
    resume, job = add_resume(client), add_job(client)
    ai.say({"reviews": [{"number": 1, "adds_claim": False, "claim": ""}]})
    results = connector(
        client,
        ("start_tailoring", {"resume_id": resume["id"], "job_id": job["id"]}),
        ("propose_edits", lambda r: {"tailoring_id": r[0]["id"], "edits": [
            {"piece_id": "p5", "new_text": "Languages: Python, SQL, Java", "requirement": "Python", "reason": "Order"}]}),
        ("decide_edits", lambda r: {"tailoring_id": r[0]["id"], "edit_ids": [r[1]["edits"][0]["id"]], "decision": "accepted"}),
        ("export_resume", lambda r: {"tailoring_id": r[0]["id"]}))
    assert results[2]["refused"] == []
    assert results[3] == {"version": 2, "download_page": f"http://localhost:8080/resumes/{resume['id']}"}


def test_connector_tools_cannot_reach_someone_elses_records(client, other):
    tailoring = tailor(client)
    t, job, resume = tailoring["id"], tailoring["job"]["id"], tailoring["resume"]["id"]
    results = connector(
        other, ("list_resumes", {}), ("list_jobs", {}), ("get_resume", {"resume_id": resume}),
        ("update_application", {"job_id": job, "status": "rejected"}), ("start_tailoring", {"resume_id": resume, "job_id": job}),
        ("get_tailoring", {"tailoring_id": t}), ("propose_edits", {"tailoring_id": t, "edits": []}),
        ("decide_edits", {"tailoring_id": t, "edit_ids": [], "decision": "rejected"}), ("export_resume", {"tailoring_id": t}))
    assert results[:2] == [[], []]
    assert all("We couldn't find that." in r for r in results[2:]), results


def test_the_connector_needs_its_own_token(client):
    site_token = client.headers["Authorization"].removeprefix("Bearer ")
    for token in ("", "nonsense", site_token):
        reply = client.post("/mcp", headers={"Authorization": f"Bearer {token}"}, json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"})
        assert reply.status_code == 401
        assert "resource_metadata" in reply.headers["www-authenticate"]
    with pytest.raises(BaseExceptionGroup):
        connector(client, ("list_resumes", {}), token="nonsense")


def test_apps_can_find_out_where_to_sign_in(make_client):
    client = make_client(auth_mode="supabase", supabase_url="https://demo.supabase.co")
    details = client.get("/.well-known/oauth-protected-resource/mcp").json()
    assert details["resource"] == "http://localhost:8080/mcp"
    assert details["authorization_servers"] == ["https://demo.supabase.co/auth/v1"]
