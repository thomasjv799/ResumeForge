# Job Hunt Pipeline · ResumeForge

Job Hunt Pipeline is the main application. ResumeForge provides its upload, resume review and editing workflow.

## Available in Stage 1

- Signed-in, private workspace with durable jobs, dashboard counts, search, filters, and application list/board views.
- Manually save job details and an application link. Opening Apply never changes the recorded status.
- Track status, application date, notes and dated history. Conflicting edits invite refresh; retried saves do not duplicate records.
- Upload DOCX or UTF-8 text, see animated parsing and five transparent structure checks, then explicitly allow editing of a separate copy.
- Explicitly save immutable original/approved text versions to a job, download text, and select the version submitted with that application.
- Owner-scoped storage and cascading job deletion. Files parse locally; only an explicit save stores extracted text in the account.

The structure score checks email and section headings. It is not an ATS assessment. Automated 48-hour job discovery, AI tailoring, formatted Word/PDF output, Google Drive and recruiter email campaigns remain upcoming; the app does not simulate those integrations.

## Main application

`pipeline/` uses React, TypeScript, Tailwind, Motion and the supported Sites Vinext/Cloudflare runtime with D1 storage. See [setup and runtime notes](pipeline/README.md).

```sh
cd pipeline
npm ci
npm run build
# Apply each migration in drizzle/ in order, as described in pipeline/README.md.
npm run dev -- --port 4173
```

Portable local development uses a fictional local identity. Hosted identity is supplied by Sites; production never enables that local sign-in simulation.

## Retained Python API and Vite workspace

The earlier `frontend/` workspace and `app/` Python API remain available, including conservative LaTeX extraction and job-description extraction. The fictional sample workspace is explicitly a demo.

```sh
uv sync --frozen
cd frontend
npm ci
npm run build:backend
cd ..
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Verification

```sh
npm --prefix pipeline run typecheck
npm --prefix pipeline test
npm --prefix pipeline run lint
npm --prefix pipeline run build
npm --prefix frontend run build
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run format:check
uv run --frozen python -m pytest -q
```

The live LinkedIn smoke test is opt-in (`RUN_LIVE_JD_TESTS=1`) and depends on network access. Browser visual, keyboard, screen-reader and Lighthouse audits remain unverified because browser automation was blocked by an enforced policy. Component and local HTTP checks do not replace those audits.

See the approved [design](docs/superpowers/specs/2026-10-11-job-hunt-pipeline-design.md), [foundation plan](docs/superpowers/plans/2026-10-11-pipeline-foundation.md), and [remaining work](TODO.md). The supplied Word template is an ignored private reference and is never included in a Site artifact.
