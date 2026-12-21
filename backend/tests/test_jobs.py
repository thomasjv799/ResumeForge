import json
from uuid import uuid4

import httpx
import pytest

from app.services.jobpage import PageReader
from tests.conftest import POSTING, add_job


def change(job, **values):
    return {"revision": job["revision"], "status": job["status"], "applied_on": None, "notes": "", **values}


def test_a_saved_job_keeps_a_dated_history(client):
    job = add_job(client)
    url = f"/api/v1/jobs/{job['id']}"
    assert client.patch(f"{url}/application", json=change(job, status="applied")).status_code == 422
    applied = client.patch(f"{url}/application", json=change(job, status="applied", applied_on="2026-12-20", notes="Sent")).json()
    assert (applied["status"], applied["applied_on"], applied["notes"]) == ("applied", "2026-12-20", "Sent")
    history = client.get(url).json()["history"]
    assert [(e["from_status"], e["to_status"]) for e in history] == [(None, "saved"), ("saved", "applied")]


def test_a_change_made_from_an_old_copy_is_refused(client):
    job = add_job(client)
    url = f"/api/v1/jobs/{job['id']}/application"
    assert client.patch(url, json=change(job, notes="first")).status_code == 200
    late = client.patch(url, json=change(job, notes="second"))
    assert late.status_code == 409
    assert "Refresh" in late.json()["detail"]


@pytest.mark.parametrize("link", ["javascript:alert(1)", "https://user:pass@example.com", "ftp://example.com"])
def test_unsafe_application_links_are_refused(client, link):
    assert client.post("/api/v1/jobs", json={"title": "a", "company": "b", "apply_url": link}).status_code == 422


def test_changing_the_posting_clears_its_requirements(client):
    job = add_job(client)
    url = f"/api/v1/jobs/{job['id']}"
    job = client.put(f"{url}/requirements", json={"requirements": [{"text": "Python", "keywords": ["Python"]}]}).json()
    assert job["requirements"][0]["required"] is True
    body = {"title": "Backend Engineer", "company": "Acme", "description": POSTING + " Go.", "revision": job["revision"]}
    assert client.put(url, json=body).json()["requirements"] is None


def test_deleting_a_job(client):
    job = add_job(client)
    assert client.delete(f"/api/v1/jobs/{job['id']}").status_code == 204
    assert client.get(f"/api/v1/jobs/{job['id']}").status_code == 404
    assert client.get(f"/api/v1/jobs/{uuid4()}").status_code == 404


PAGE = f"<html><body><h1>Engineer</h1><div class='job-description'>{'Python work. ' * 30}</div></body></html>"


def reader(pages: dict, addresses: dict | None = None):
    asked = []

    def answer(request):
        host = request.headers["host"]
        asked.append((request.url.host, host + request.url.path))
        reply = pages[host + request.url.path]
        return httpx.Response(302, headers={"location": reply[3:]}) if reply.startswith("-> ") else httpx.Response(200, text=reply)

    page_reader = PageReader(httpx.MockTransport(answer), lambda host: (addresses or {}).get(host, ["93.184.216.34"]))
    page_reader.asked = asked
    return page_reader


def read(make_client, page_reader, url):
    return make_client(pages=page_reader).post("/api/v1/jobs/read-link", json={"url": url})


def test_a_plain_page_fills_in_the_job(make_client):
    pages = reader({"jobs.example.com/1": PAGE})
    job = read(make_client, pages, "https://jobs.example.com/1").json()
    assert job["title"] == "Engineer"
    assert "Python work." in job["description"]
    assert pages.asked == [("93.184.216.34", "jobs.example.com/1")]  # connects to the address that was checked


def test_a_structured_posting_is_preferred(make_client):
    record = {"@type": "JobPosting", "title": "Data Engineer", "hiringOrganization": {"name": "Acme"},
              "description": "&lt;p&gt;" + "Build pipelines. " * 20 + "&lt;/p&gt;",
              "jobLocation": {"address": {"addressLocality": "Austin", "addressRegion": "TX"}}}
    page = f'<script type="application/ld+json">{json.dumps({"@graph": [record]})}</script>{PAGE}'
    job = read(make_client, reader({"a.example/1": page}), "https://a.example/1").json()
    assert (job["title"], job["company"], job["location"]) == ("Data Engineer", "Acme", "Austin, TX")
    assert job["description"].startswith("Build pipelines.")


def test_greenhouse_and_lever_use_their_open_feeds(make_client):
    pages = reader({
        "boards-api.greenhouse.io/v1/boards/acme/jobs/12": json.dumps(
            {"title": "SRE", "company_name": "Acme", "location": {"name": "Remote"}, "content": "&lt;p&gt;" + "On call. " * 40}),
        "api.lever.co/v0/postings/acme/ab-12": json.dumps(
            {"text": "Designer", "categories": {"location": "Pune"}, "descriptionPlain": "Design things. " * 20,
             "lists": [{"text": "You have", "content": "<li>Figma</li>"}]})})
    green = read(make_client, pages, "https://boards.greenhouse.io/acme/jobs/12").json()
    assert (green["title"], green["location"]) == ("SRE", "Remote")
    lever = read(make_client, pages, "https://jobs.lever.co/acme/ab-12").json()
    assert lever["title"] == "Designer"
    assert "Figma" in lever["description"]


@pytest.mark.parametrize("address", ["127.0.0.1", "10.0.0.5", "169.254.169.254", "192.168.1.1", "100.64.0.1", "::1",
                                     "::ffff:10.0.0.1", "fd00::1", "64:ff9b::a00:1", "2002:a00:1::", "0.0.0.0", "224.0.0.1"])
def test_private_addresses_are_never_contacted(make_client, address):
    pages = reader({"inside.example/": PAGE}, {"inside.example": [address]})
    assert read(make_client, pages, "http://inside.example/").status_code == 422
    assert pages.asked == []


def test_a_redirect_to_a_private_address_is_refused(make_client):
    pages = reader({"a.example/1": "-> http://metadata.example/latest"}, {"metadata.example": ["169.254.169.254"]})
    assert read(make_client, pages, "https://a.example/1").status_code == 422
    assert len(pages.asked) == 1


@pytest.mark.parametrize("url", ["https://www.linkedin.com/jobs/view/1", "https://acme.wd1.myworkdayjobs.com/1",
                                 "https://thin.example/", "https://loop.example/", "file:///etc/passwd", "http://a.example:22/"])
def test_unreadable_pages_ask_for_pasted_text(make_client, url):
    pages = reader({"thin.example/": "<p>Please turn on JavaScript</p>", "loop.example/": "-> https://loop.example/"})
    response = read(make_client, pages, url)
    assert response.status_code == 422
    assert response.json()["detail"] == "We couldn't read that page. Paste the job text instead."
