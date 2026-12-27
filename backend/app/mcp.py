"""The connector: the same features for Claude and other AI apps, through the same rules as the website."""

from collections.abc import Callable
from contextlib import suppress
from datetime import date
from typing import Annotated, Literal
from urllib.parse import urlparse
from uuid import UUID

import anyio.to_thread
from fastapi import FastAPI
from mcp.server import MCPServer
from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.provider import AccessToken
from mcp.server.auth.settings import AuthSettings
from mcp.server.mcpserver.exceptions import ToolError
from mcp.server.transport_security import TransportSecuritySettings
from pydantic import Field, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import CONNECTOR
from app.core.errors import AppError, Conflict
from app.db.models import Job, Resume, ResumeVersion
from app.services import jobs, resumes, tailoring
from app.services.profiles import ensure_profile, owned
from app.services.score import Score

INSTRUCTIONS = f"""Resume Forge keeps a person's resumes, saved jobs and tailorings.
To tailor a resume: call list_resumes and list_jobs (or save_job), then start_tailoring. Write the edits yourself and send
them with propose_edits. Resume Forge checks each one for invented claims. Show the person every edit, its check result and
any warnings, and only call decide_edits with what they chose. Edits that didn't pass must be decided on the website.
{tailoring.RULES}"""


class _Tokens:
    def __init__(self, app: FastAPI):
        self.app = app

    async def verify_token(self, token: str) -> AccessToken | None:
        with suppress(AppError):
            user = await anyio.to_thread.run_sync(self._user, token)
            return AccessToken(token=token, client_id="connector", scopes=[], subject=str(user.id))
        return None

    def _user(self, token: str):
        user = self.app.state.verifier.verify(token, CONNECTOR)
        with self.app.state.sessions() as db:
            ensure_profile(db, user)
        return user


def build_connector(app: FastAPI) -> MCPServer:
    settings = app.state.settings
    site = settings.site_url.rstrip("/")
    issuer = f"{settings.supabase_url.rstrip('/')}/auth/v1" if settings.supabase_url else site
    server = MCPServer(
        "Resume Forge", instructions=INSTRUCTIONS, token_verifier=_Tokens(app),
        # The verifier checks who the token is for by itself.
        auth=AuthSettings(issuer_url=issuer, resource_server_url=f"{site}/mcp", validate_token_resource=False))

    def work[T](action: Callable[[Session, UUID], T]) -> T:
        token = get_access_token()
        if token is None or token.subject is None:
            raise ToolError("Sign in to Resume Forge first.")
        try:
            with app.state.sessions() as db:
                return action(db, UUID(token.subject))
        except AppError as error:
            raise ToolError(error.message) from error
        except ValidationError as error:
            raise ToolError("; ".join(e["msg"] for e in error.errors())) from error

    def evidence(score: Score) -> list[dict]:
        return [{"text": e.requirement.text, "required": e.requirement.required, "status": e.status, "evidence": e.quote}
                for e in score.evidence]

    def describe(state: tailoring.State) -> dict:
        before, after = state.scores()
        return {
            "id": str(state.tailoring.id), "status": state.tailoring.status, "error": state.tailoring.error,
            "job": f"{state.job.title} at {state.job.company}", "resume": state.resume.name,
            "match_score_before": before.value, "match_score_now": after.value,
            "requirements": evidence(after),
            "edits": [{"id": str(e.id), "piece_id": e.piece_id, "old_text": e.old_text, "new_text": e.new_text,
                       "reason": e.reason, "check": e.check_status, "warnings": e.claims, "decision": e.decision}
                      for e in state.edits],
            "review_on_website": f"{site}/tailorings/{state.tailoring.id}"}

    def job_line(job: Job) -> dict:
        return {"id": str(job.id), "title": job.title, "company": job.company, "location": job.location, "status": job.status,
                "applied_on": job.applied_on and job.applied_on.isoformat(), "notes": job.notes, "link": job.apply_url}

    def pieces(version: ResumeVersion) -> list[dict]:
        return [{"piece_id": p.id, "section": p.section, "text": p.text} for p in resumes.pieces(version)]

    @server.tool()
    def list_resumes() -> list[dict]:
        """List the person's saved resumes."""
        return work(lambda db, owner: [
            {"id": str(r.id), "name": r.name, "format": r.source_format, "ready": r.confirmed}
            for r in db.scalars(select(Resume).where(Resume.owner_id == owner).order_by(Resume.created_at.desc()))])

    @server.tool()
    def get_resume(resume_id: UUID) -> dict:
        """Read the latest version of a resume, with the id of each line that can be reworded."""
        def action(db: Session, owner: UUID) -> dict:
            resume = owned(db, Resume, owner, resume_id)
            version = resumes.latest(db, resume)
            return {"id": str(resume.id), "name": resume.name, "ready": resume.confirmed, "version_id": str(version.id),
                    "version": version.number, "text": "\n".join(resumes.text_lines(version.source, version.fields)),
                    "pieces": pieces(version)}
        return work(action)

    @server.tool()
    def list_jobs() -> list[dict]:
        """List saved jobs and how each application is going."""
        return work(lambda db, owner: [job_line(job) for job in jobs.all_jobs(db, owner)])

    @server.tool()
    def save_job(
        title: str = "", company: str = "", description: str = "", location: str = "",
        link: Annotated[str | None, Field(description="With only a link, Resume Forge reads the posting itself")] = None,
    ) -> dict:
        """Save a job posting from its text, or from a link."""
        def action(db: Session, owner: UUID) -> dict:
            values = {"title": title, "company": company, "location": location, "description": description}
            if link and not description.strip():
                page = app.state.pages.read(link)
                values = {key: value.strip() or getattr(page, key) for key, value in values.items()}
            return job_line(jobs.create(db, owner, jobs.JobInput(**values, apply_url=link)))
        return work(action)

    @server.tool()
    def update_application(job_id: UUID, status: jobs.Status | None = None, applied_on: date | None = None,
                           notes: Annotated[str | None, Field(description="Replaces the existing notes")] = None) -> dict:
        """Change an application's status, date or notes. Anything left out stays as it is. 'applied' needs a date."""
        def action(db: Session, owner: UUID) -> dict:
            job = owned(db, Job, owner, job_id)
            return job_line(jobs.update_application(db, owner, job_id, jobs.ApplicationUpdate(
                revision=job.revision, status=status or job.status, applied_on=applied_on or job.applied_on,
                notes=job.notes if notes is None else notes, submitted_version_id=job.submitted_version_id)))
        return work(action)

    @server.tool()
    def check_match(resume_id: UUID, job_id: UUID) -> dict:
        """See how well a resume fits a saved job before tailoring, and which requirements are missing. Doesn't count towards
        the daily limit. A quick estimate only looks for skills named in the posting."""
        def action(db: Session, owner: UUID) -> dict:
            found = tailoring.match(db, owner, resume_id, job_id)
            return {"match_score": found.score.value, "quick_estimate": found.estimate, "resume_version": found.version.number,
                    "requirements": evidence(found.score)}
        return work(action)

    @server.tool()
    def start_tailoring(resume_id: UUID, job_id: UUID) -> dict:
        """Start tailoring a resume to a job. Returns the lines, the job and the rules. Counts towards the daily limit."""
        def action(db: Session, owner: UUID) -> dict:
            started = tailoring.start(db, app.state.ai, owner, resume_id, job_id, "connector")
            state = tailoring.load(db, owner, started.id)
            return {**describe(state), "pieces": pieces(state.version), "job_description": state.job.description,
                    "confirmed_facts": [f.text for f in resumes.facts(db, owner)], "rules": tailoring.RULES}
        return work(action)

    @server.tool()
    def propose_edits(tailoring_id: UUID, edits: Annotated[list[tailoring.Proposal], Field(max_length=tailoring.MAX_EDITS)]) -> dict:
        """Send edits you wrote. Each is checked for invented claims. Returns every edit with its check result."""
        def action(db: Session, owner: UUID) -> dict:
            state = tailoring.load(db, owner, tailoring_id, lock=True)
            if state.tailoring.status != "ready":
                raise Conflict("This tailoring isn't ready yet.")
            if len(state.edits) + len(edits) > 60:
                raise Conflict("This tailoring has too many edits. Decide on the ones it has.")
            tailoring.add_edits(db, app.state.ai, state, edits, "connector")
            return describe(state)
        return work(action)

    @server.tool()
    def get_tailoring(tailoring_id: UUID) -> dict:
        """Read a tailoring's progress, edits, warnings and match score."""
        return work(lambda db, owner: describe(tailoring.load(db, owner, tailoring_id)))

    @server.tool()
    def decide_edits(tailoring_id: UUID, edit_ids: list[UUID], decision: Literal["accepted", "rejected"]) -> dict:
        """Accept or reject edits after the person has seen them and chosen. Edits that didn't pass both checks can't be
        accepted here."""
        def action(db: Session, owner: UUID) -> dict:
            state = tailoring.load(db, owner, tailoring_id, lock=True)
            refused = []
            for edit_id in edit_ids:
                try:
                    tailoring.decide(db, state, edit_id, decision, entrance="connector")
                except AppError as error:
                    refused.append({"edit_id": str(edit_id), "why": error.message})
            return {**describe(state), "refused": refused}
        return work(action)

    @server.tool()
    def export_resume(tailoring_id: UUID) -> dict:
        """Save the accepted edits as a new resume version and get the page where the person can download it."""
        def action(db: Session, owner: UUID) -> dict:
            version = tailoring.finish(db, tailoring.load(db, owner, tailoring_id, lock=True))
            return {"version": version.number, "download_page": f"{site}/resumes/{version.resume_id}"}
        return work(action)

    return server


def connector_app(app: FastAPI, server: MCPServer):
    host = urlparse(app.state.settings.site_url).netloc
    origin = app.state.settings.site_url.rstrip("/")
    return server.streamable_http_app(stateless_http=True, json_response=True, transport_security=TransportSecuritySettings(
        allowed_hosts=[host], allowed_origins=[origin]))
