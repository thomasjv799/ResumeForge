# Spec: Resume Forge prototype — V1

Follows the approved "Resume Forge revamp design" of 22 December 2026.

## Objective

A job seeker signs in, brings a resume (LaTeX, PDF or Word) and a job posting, and gets a tailored
resume that contains nothing they did not write or confirm. The same work can be done from a connected
AI app through MCP. Applications are tracked in the same place.

The prototype must run on one computer with one command and no outside accounts, so every part can be
tried before Supabase, Google and OpenRouter are set up.

It has failed, even if it runs, when a tailored resume claims something the person never said, when one
user can read another user's records, or when AI spending has no ceiling.

## Capability map

| Module | Responsibility | Depends on |
| --- | --- | --- |
| identity | Google sign-in through Supabase, local sign-in for development, profiles | — |
| tracker | Jobs, application status, history | identity |
| documents | Isolated text extraction and PDF building | — |
| resumes | Import, review, versions, templates, export | identity, documents |
| tailoring | Requirements, edits, no-invention check, score | resumes, tracker |
| assistant | Chat beside an open tailoring | tailoring |
| connector | MCP tools over the same services | tailoring, tracker |

## Tech stack

- Backend: Python 3.12, FastAPI, SQLAlchemy 2, psycopg 3, Alembic, PyJWT, official MCP Python SDK 2
- Documents service: Python 3.12, FastAPI, pypdf, python-docx, Tectonic
- Website: Next.js 16, React 19, TypeScript, Tailwind 4, `@supabase/ssr`
- Postgres 17, Caddy 2, Docker Compose

## Commands

```
Run everything:   docker compose up --build        → http://localhost:8080
Backend tests:    cd backend && uv run pytest -q
Documents tests:  docker build --target test -t rf-documents-test documents && docker run --rm --network none rf-documents-test
Website checks:   cd web && npm test && npm run lint && npm run typecheck && npm run build
API types:        cd backend && uv run python -m scripts.export_openapi && cd ../web && npm run api:types
Whole-app check:  scripts/smoke.sh
```

## Project structure

```
backend/     API, assistant, MCP connector, all product rules, migrations, tests
documents/   Opens uploaded files and builds PDFs. No secrets, no internet
web/         Website
scripts/     Whole-app check
docs/specs/  This file
```

## Code style

Rules live in `services/`; routes and MCP tools only translate. Every service function takes the owner.

```python
def get_resume(db: Session, owner: UUID, resume_id: UUID) -> Resume:
    return owned(db, Resume, owner, resume_id)  # raises NotFound for someone else's record
```

## Decisions made for the prototype

| Question | Choice | Why |
| --- | --- | --- |
| Working without Supabase | `AUTH_MODE=local` signs in as a made-up person. The backend refuses to start in this mode unless the site address is this computer | Everything can be tried now, and it cannot be left on by mistake in public |
| Working without an AI key | A rule-based engine finds requirements and makes only wording and ordering edits. The interface says AI is not connected | The flow works end to end without pretending to be AI |
| AI provider | Any OpenAI-compatible address: OpenRouter by default, Ollama for local trials | One client covers both |
| Browser and tokens | The website keeps the token in an HTTP-only cookie and forwards calls to the backend | Scripts in the page never see a token |
| Score | The AI lists requirements with their keywords; code finds the resume line that proves each and does the arithmetic | The same resume always gets the same score, and it updates as edits are accepted at no cost |
| No-invention check | Code and AI must both agree. If the AI check did not run, the edit is marked unverified and never pre-selected | Only two agreeing checks count as passed |
| Background work | Runs in the backend process with progress saved. A restart marks unfinished runs as failed, and failed runs do not use the daily limit | Enough for one container; a queue is a listed follow-up |
| Uploaded files | Kept in Postgres | Avoids a second storage system in the prototype |
| Limits | 5 tailorings and 30 assistant messages a day, plus a monthly spending cap | Design |
| October app | Its tracker, visual style and LaTeX parser are moved here. Its branch is untouched | Nothing is lost while the new tracker is tried |

## Testing strategy

- Most tests go through the HTTP API against a real Postgres, so they check behaviour, not internals.
- MCP tools are tested through a real MCP client.
- The parser, template escaping, link safety and no-invention check also have direct tests with hostile input.
- AI replies are scripted in tests. No test calls a live model or website.
- For every record type, another user's request gets 404.

## Boundaries

- Always: filter by owner; escape text going into LaTeX; treat job text and uploads as untrusted; run tests before a commit.
- Ask first: creating paid or hosted accounts, deploying, deleting the October app.
- Never: commit secrets or the private Word template; put resume text or tokens in logs; let the assistant accept its own edit.

## Success criteria

1. `docker compose up --build` on a clean checkout serves the site with no settings filled in.
2. A person can sign in locally, save a job, import a `.tex`, `.pdf` and `.docx` resume, tailor one, decide each edit, and download PDF, Word and `.tex`.
3. A LaTeX resume exported with no accepted edits is identical to the upload, byte for byte.
4. An edit that adds a number, tool, employer or stronger claim is never marked as passed.
5. PDF and Word exports of a template resume contain the same words.
6. An MCP client can list resumes, start a tailoring, propose edits and read results, and gets nothing without a token.
7. The sixth tailoring in a day is refused with the time it resets.
8. Private network addresses are refused as job links, including through a redirect.
9. The documents service has no route to the internet.

## Out of scope (deferred)

- Creating the Supabase project and Google client: only the owner can.
- Public hosting, privacy policy and a security review: needed before real users.
- Durable job queue: needed when there is more than one backend container.
- A 20-pair evaluation set to choose the OpenRouter model: needs a key and spending.
- Streaming assistant replies.
- Job discovery, Drive sync, recruiter email, payments, cover letters.

## Open questions

None block the prototype.
