"""Checking how well a resume fits a saved job, before any tailoring."""

from tests.conftest import add_job, add_resume, tailor
from tests.test_privacy import connector
from tests.test_tailoring import REQUIREMENTS, proposals


def match(client, resume, job):
    return client.get(f"/api/v1/jobs/{job['id']}/match", params={"resume_id": resume["id"]})


def statuses(score):
    return {e["requirement"]["text"]: e["status"] for e in score["evidence"]}


def test_an_unread_job_gets_a_quick_estimate(client):
    result = match(client, add_resume(client), add_job(client)).json()
    assert result["estimate"] is True
    assert statuses(result["score"]) == {"Python": "met", "SQL": "met", "Kubernetes": "met", "Terraform": "missing"}
    assert result["score"]["value"] == 86  # 6 of 7 points, because required skills count double
    assert result["version"]["number"] == 1


def test_checking_uses_no_ai_no_daily_use_and_saves_nothing(make_client, ai):
    client = make_client(ai_model="test", daily_tailorings=1)
    resume, job = add_resume(client), add_job(client)
    assert match(client, resume, job).status_code == 200
    assert ai.requests == []
    assert client.get("/api/v1/me").json()["tailorings_used"] == 0
    assert client.get("/api/v1/tailorings").json() == []
    assert client.get(f"/api/v1/jobs/{job['id']}").json()["job"] == job
    # The AI still reads the job when tailoring starts.
    ai.say(REQUIREMENTS)
    ai.say(proposals())
    assert tailor(client, resume, job)["job"]["requirements"][0]["text"] == "Python"
    assert match(client, resume, job).status_code == 200  # still works once the day's limit is used


def test_saved_requirements_give_the_same_score_as_a_tailoring(make_client, ai):
    client = make_client(ai_model="test")
    resume, job = add_resume(client), add_job(client)
    ai.say(REQUIREMENTS)
    ai.say(proposals())
    before = tailor(client, resume, job)["before"]
    result = match(client, resume, job).json()
    assert result["estimate"] is False
    assert result["score"] == before


def test_the_latest_version_is_checked(client):
    resume = add_resume(client, "cv.docx", b"PK")
    detail = client.get(f"/api/v1/resumes/{resume['id']}").json()
    client.post(f"/api/v1/resumes/{resume['id']}/confirm", json=detail["check"]["fields"])
    client.post(f"/api/v1/versions/{detail['versions'][0]['id']}/template", json={"template": "modern"})
    assert match(client, resume, add_job(client)).json()["version"]["number"] == 2


def test_a_posting_with_no_known_skills_has_no_score(client):
    job = add_job(client, description="We want a kind person who enjoys walking dogs in every kind of weather.")
    assert match(client, add_resume(client), job).json()["score"] == {"value": None, "evidence": []}


def test_an_unchecked_import_or_missing_description_says_what_to_do(client):
    resume, job = add_resume(client), add_job(client)
    unchecked = match(client, add_resume(client, "cv.docx", b"PK"), job)
    assert (unchecked.status_code, unchecked.json()["detail"]) == (422, "Check the imported resume first.")
    empty = match(client, resume, add_job(client, description=""))
    assert (empty.status_code, empty.json()["detail"]) == (422, "Add the job description first.")


def test_someone_elses_resume_or_job_looks_missing(client, other):
    resume, job = add_resume(client), add_job(client)
    assert match(other, resume, job).status_code == 404
    assert match(other, add_resume(other), job).status_code == 404
    assert match(other, resume, add_job(other)).status_code == 404


def test_an_ai_app_can_check_a_match(client, other):
    ids = {"resume_id": add_resume(client)["id"], "job_id": add_job(client)["id"]}
    [result] = connector(client, ("check_match", ids))
    assert (result["match_score"], result["quick_estimate"], result["resume_version"]) == (86, True, 1)
    assert {"text": "Terraform", "required": False, "status": "missing", "evidence": None} in result["requirements"]
    assert client.get("/api/v1/me").json()["tailorings_used"] == 0
    assert "We couldn't find that." in connector(other, ("check_match", ids))[0]
