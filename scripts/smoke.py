"""Runs inside the backend container (see smoke.sh) and goes in through the front door, like a browser would."""

import io
import time

import httpx
from docx import Document

SITE = "http://localhost:8080"
TEX = rb"""\documentclass[11pt]{article}
\begin{document}
\section{Experience}
\begin{itemize}
\item Helped move reports to K8s, cutting run time by 30\% \textit{\small 2021, \textbf{Austin}} \textsc{Lead}
\end{itemize}
\end{document}
"""


def step(name, passed, detail=""):
    print(("ok    " if passed else "FAIL  ") + name, detail if not passed else "")
    if not passed:
        raise SystemExit(1)


token = httpx.post("http://localhost:8000/api/v1/local/sign-in").json()["token"]
web = httpx.Client(base_url="http://caddy:8080", headers={"Host": "localhost:8080", "Origin": SITE}, cookies={"rf_session": token}, timeout=90)

step("landing page", "Keep every word true" in web.get("/").text)
step("dashboard", "Alex Rivera" in web.get("/dashboard").text)
step("another host name gets nothing", "Resume Forge" not in web.get("/", headers={"Host": "elsewhere.example"}).text)
step("another site can't make changes", web.post("/api/backend/jobs", json={}, headers={"Origin": "https://elsewhere.example"}).status_code == 403)

made = []
try:
    job = web.post("/api/backend/jobs", json={"title": "Smoke test", "company": "Acme", "description": "We run payments.\nMust have\nKubernetes and Python in production"}).json()
    made.append(f"/jobs/{job['id']}")
    resume = web.post("/api/backend/resumes", files={"file": ("smoke.tex", TEX)}).json()
    made.append(f"/resumes/{resume['id']}")
    version = web.get(f"/api/backend/resumes/{resume['id']}").json()["versions"][0]["id"]
    step("unchanged LaTeX comes back byte for byte", web.get(f"/api/backend/versions/{version}/export.tex").content == TEX)
    pdf = web.get(f"/api/backend/versions/{version}/export.pdf")
    step("PDF", pdf.content.startswith(b"%PDF"), pdf.text[:300])

    document, out = Document(), io.BytesIO()
    for line in ("Alex Rivera", "alex@example.com"):
        document.add_paragraph(line)
    document.add_heading("Experience", 1)
    document.add_paragraph("Built Python APIs for payments", style="List Bullet")
    document.save(out)
    word = web.post("/api/backend/resumes", files={"file": ("smoke.docx", out.getvalue())}).json()
    made.append(f"/resumes/{word['id']}")
    detail = web.get(f"/api/backend/resumes/{word['id']}").json()
    web.post(f"/api/backend/resumes/{word['id']}/confirm", json=detail["check"]["fields"]).raise_for_status()
    for template in ("classic", "modern", "compact"):
        made_version = web.post(f"/api/backend/versions/{detail['versions'][0]['id']}/template", json={"template": template}).json()["id"]
        for kind, start in (("pdf", b"%PDF"), ("docx", b"PK"), ("tex", b"\\documentclass")):
            got = web.get(f"/api/backend/versions/{made_version}/export.{kind}")
            step(f"{template} template as {kind}", start in got.content[:200], got.text[:300])

    match = web.get(f"/api/backend/jobs/{job['id']}/match", params={"resume_id": resume["id"]})
    step("match before tailoring", match.is_success and match.json()["score"]["value"] == 50, match.text[:300])

    started = web.post("/api/backend/tailorings", json={"resume_id": resume["id"], "job_id": job["id"]})
    if started.status_code == 429:
        print("skip  tailoring (today's limit is used)")
    else:
        step("tailoring starts", started.status_code == 201, started.text)
        url = f"/api/backend/tailorings/{started.json()['id']}"
        for _ in range(300):
            if (result := web.get(url).json())["status"] != "running":
                break
            time.sleep(1)
        step("tailoring finishes", result["status"] == "ready", result["error"])
        step("review page", web.get(url.replace("/api/backend", "")).status_code == 200)

    connector = web.post("/api/backend/me/connector-token").json()["token"]
    ask = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
    accept = {"Accept": "application/json, text/event-stream"}
    step("connector refuses without a token", web.post("/mcp", json=ask, headers=accept).status_code == 401)
    answer = web.post("/mcp", json=ask, headers={**accept, "Authorization": f"Bearer {connector}"})
    step("connector lists its tools", "start_tailoring" in answer.text, answer.text[:300])
finally:
    for path in made:
        web.delete(f"/api/backend{path}")
print("Everything works.")
