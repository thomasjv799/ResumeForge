# Job Hunt Pipeline Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Job Hunt Pipeline the main hosted app with durable jobs, application tracking and the existing ResumeForge workflow attached to each job.

**Architecture:** Prepare a `pipeline/` application from the supported Sites Vinext starter, retaining React/TypeScript and the current Tailwind/Motion design. Use Sites identity and D1 for user-owned records; port the resume intake components into the new app while keeping the existing Python and Vite application working during the transition. Publish the completed application to the existing private Site, preserving its identity and audience.

**Tech Stack:** React, TypeScript, Tailwind, Motion, Vinext, Cloudflare Workers, D1/Drizzle, Vitest and Testing Library. Use the starter's pinned dependencies; add only packages needed for the retained resume intake and tests.

**Spec:** `docs/superpowers/specs/2026-10-11-job-hunt-pipeline-design.md` — Stage 1. Stages 2 and 3 require their own focused implementation plans; they are not simulated as working features in this stage.

## Global Constraints

- Job Hunt Pipeline becomes the main application. ResumeForge remains its resume generator.
- Opening Apply does not mark a job Applied; the user records completion after submitting on the employer site.
- Every record belongs to the signed-in user. Validate ownership on every server read, write and file download.
- Carry over the existing explicit edit-permission gate.
- An unavailable connection disables its dependent action and explains the missing setup.
- Keep React, TypeScript, Tailwind and Motion.
- Preserve the existing Site ID `appgprj_6ac1596e432c81918d6f18228f47cdd1` and owner-private audience.
- Never publish the supplied reference template or treat its example content as user facts.

## Review Focus

- Missing identity or another user's object ID must never return that user's records; pin this in Task 1.
- Duplicate submits and stale tabs must not duplicate jobs or overwrite newer status history; pin this in Task 2.
- An Apply click or a failed save must not claim an application was submitted; pin this in Task 3.
- Cancelling an upload or switching jobs must not attach a late result to the wrong job; pin this in Task 4.
- Refreshing a nested route and signing in must retain the intended destination; pin this in Task 5.

## File responsibilities

- `pipeline/app/`: routed pages, layout, existing starter identity helper and API route handlers.
- `pipeline/lib/pipeline/contracts.ts`: shared input/output types and validation.
- `pipeline/lib/pipeline/repository.ts`: D1 queries, ownership predicates and atomic mutations.
- `pipeline/lib/pipeline/service.ts`: validation, lifecycle rules, idempotency and conflict responses.
- `pipeline/lib/pipeline/client.ts`: typed browser API calls and structured errors.
- `pipeline/components/pipeline/`: navigation, job form, job detail, applications board and activity history.
- `pipeline/components/resume/`: ported intake, extraction and consent editor, with job-link save controls.
- `pipeline/db/schema.ts` and generated migrations: durable schema only.
- `pipeline/tests/`: service, component and database integration tests.
- Existing `frontend/` and `app/`: retained compatibility surface, no unrelated rewrite.

## Task 1: Protected persistent job records

**Files:** Create the supported starter in `pipeline/`; add `lib/pipeline/contracts.ts`, `repository.ts`, `service.ts`, `app/api/jobs/route.ts`, `app/api/jobs/[id]/route.ts`, `tests/jobs.test.ts` and `tests/database.test.ts`; modify `db/schema.ts` and generate migrations.

**Interfaces:** `JobInput = {title:string; company:string; location:string; applyUrl:string; description:string}`. `Job = JobInput & {id:string; ownerId:string; createdAt:string; updatedAt:string; revision:number}`. `createJob(ownerId, input, requestId): Promise<Job>`, `listJobs(ownerId): Promise<Job[]>`, `getJob(ownerId,id): Promise<Job|null>`, `deleteJob(ownerId,id,expectedRevision): Promise<void>`. `POST /api/jobs`, `GET /api/jobs`, `GET/DELETE /api/jobs/:id` return JSON envelopes `{data}` or `{error:{code,message}}`.

- [ ] Write failing tests: unauthenticated API requests return 401; user B receives 404 for user A's ID; listing B's jobs omits A's records; delete cannot cross ownership; creating then reading through a fresh repository returns the saved job.
- [ ] Run `npm test -- tests/jobs.test.ts tests/database.test.ts` inside `pipeline/`; confirm missing implementations fail.
- [ ] Configure the supported starter's `DB` binding and retained Sites identity helper. Create `jobs` and `mutation_requests` tables with owner-scoped indexes. Accept only HTTP(S) apply links, nonempty title/company (max 200 characters), location max 200, URL max 2,048 and description max 50,000. Reject oversized request bodies before parsing; require same-origin requests for mutations. Return only the current user's records.
- [ ] Use the bundled local D1 migration procedure; run the tests against a local database as well as API fixtures. Confirm records survive a fresh connection and failures return structured errors.
- [ ] Commit the starter and protected job-record implementation together, excluding generated output, local database state and credentials.

## Task 2: Application lifecycle and history

**Files:** Extend `contracts.ts`, `repository.ts`, `service.ts`, `db/schema.ts`; create `app/api/jobs/[id]/application/route.ts`, `app/api/applications/route.ts`, `tests/applications.test.ts`; append generated migrations.

**Interfaces:** `ApplicationStatus = 'saved'|'preparing'|'ready'|'applied'|'interviewing'|'selected'|'rejected'|'withdrawn'`. `Application = {jobId:string; status:ApplicationStatus; appliedOn:string|null; notes:string; submittedResumeVersionId:string|null; revision:number}`. `StatusEvent = {id:string; jobId:string; from:ApplicationStatus|null; to:ApplicationStatus; createdAt:string}`. `updateApplication(ownerId,jobId,{status,appliedOn,notes,submittedResumeVersionId,expectedRevision,requestId}): Promise<Application>`. Dates are validated calendar dates (`YYYY-MM-DD`), independent of UTC event timestamps.

- [ ] Write failing tests: new jobs begin Saved with one history event; marking Applied requires an application date; later statuses preserve that date; notes-only edits add no status event; stale revisions return 409; a repeated request ID returns the original result with no duplicate event. Require `submittedResumeVersionId` to be null until Task 4 adds version storage and ownership validation.
- [ ] Run `npm test -- tests/applications.test.ts` and confirm the new assertions fail.
- [ ] Add one application record per job and append-only status events. Implement optimistic concurrency, request-ID deduplication and atomic record/history updates using D1-supported transactions or batches; do not rely on an in-memory lock. Keep a unique owner/request-ID constraint and verify payload equality when a request ID is reused. Delete a job and its related records together.
- [ ] Run lifecycle and database tests, including two concurrent mutations from the same revision: exactly one succeeds and the other conflicts without partial history.
- [ ] Commit the lifecycle, migrations and tests.

## Task 3: Main dashboard and tracker interface

**Files:** Modify `app/layout.tsx`, `app/page.tsx`, `app/globals.css`; create `app/jobs/page.tsx`, `app/jobs/[id]/page.tsx`, `app/applications/page.tsx`, `app/outreach/page.tsx`, `app/configuration/page.tsx`, `components/pipeline/{Shell,JobForm,JobDetail,ApplicationBoard,StatusEditor}.tsx`, `lib/pipeline/client.ts`, `tests/pipeline-ui.test.tsx`.

**Interfaces:** The client consumes Tasks 1–2 API envelopes. `JobForm({onSaved:(job:Job)=>void})`; `StatusEditor({jobId,application,onSaved})`; `ApplicationBoard({items:Array<{job:Job;application:Application}>})`. Navigation: Dashboard, Jobs, Applications, Resume Generator, Outreach, Configuration.

- [ ] Write failing component tests: add a job and see it in the dashboard; reloading fetches persisted records; Apply opens its validated URL without a mutation; explicitly marking Applied submits the chosen date; failed updates keep old status and show a retryable message; conflicting updates invite refresh instead of silently overwriting.
- [ ] Run `npm test -- tests/pipeline-ui.test.tsx` and confirm failures.
- [ ] Build the shell in the existing neutral/violet visual language. Dashboard counts derive from stored records. Provide Add job, job detail, notes, filters, list and board views, loading/error/empty states, and dated history. Enable keyboard-operated status changes without requiring dragging. Outreach and Configuration explain forthcoming integrations and contain no fake connected state or nonfunctional secret storage form.
- [ ] Run component tests. Inspect mobile widths, keyboard focus and reduced-motion behavior with the supported browser if available; record any verification block without a workaround.
- [ ] Commit the working dashboard and tracker UI.

## Task 4: Attach approved resume text to a job

**Files:** Port relevant code from `frontend/src/App.tsx`, `frontend/src/intake.ts` and `frontend/src/model.ts` into `pipeline/components/resume/ResumeIntake.tsx`, `extract.ts` and `download.ts`; create `app/resume/page.tsx`, `app/jobs/[id]/resume/page.tsx`, `app/api/jobs/[id]/resumes/route.ts`, `app/api/resumes/[id]/route.ts`, `tests/resume-link.test.tsx`, `tests/resume-storage.test.ts`; extend contracts, repository, schema and migrations. New abbreviated paths in this task are relative to `pipeline/`.

**Interfaces:** `ResumeVersion = {id:string; jobId:string; fileName:string; originalText:string; approvedText:string; createdAt:string}`. `saveResumeVersion(ownerId,jobId,{fileName,originalText,approvedText,requestId}): Promise<ResumeVersion>`; `listResumeVersions(ownerId,jobId): Promise<ResumeVersion[]>`. Text fields have the existing 100,000-character limit. Versions are immutable; subsequent saves create new versions. Stage 1 persists approved extracted text, not a claim of formatted DOCX generation.

- [ ] Port the existing extraction/consent tests, then add failing cases: save is unavailable before edit permission; explicit Save to this job stores the right text and job ID; duplicate saves with the same request ID create one version; switching jobs ignores an earlier upload/save completion; another user cannot fetch a version; deleting a job removes related text and history.
- [ ] Run `npm test -- tests/resume-link.test.tsx tests/resume-storage.test.ts`; confirm new behavior fails before implementation.
- [ ] Extract intake into a reusable client component, preserving Word handling, cancellation and reduced motion. Update privacy copy: parsing is local, and selecting Save to this job stores text in the user's account. Add save, version list, text download and submitted-version selection to the job workspace. Keep original text distinct from approved text; preserve the current consent and discard behavior. Do not expose the retained local template or claim AI tailoring exists.
- [ ] Run old and new extraction/consent tests plus persistence and ownership tests. Confirm a saved version can be opened from a fresh session and assigned only to its own application.
- [ ] Commit the job-linked resume flow.

## Task 5: Verify, migrate the existing Site and hand off

**Files:** Update `.github/workflows/tests.yml`, `README.md`, `TODO.md` and `pipeline/README.md`; use the existing Site checkout's `.openai/hosting.json` to replace static hosting with the supported starter runtime and `DB` binding.

**Interfaces:** Existing Site project ID and audience remain unchanged. Production routes from Tasks 1–4 serve authenticated user-owned data. The legacy frontend and Python API continue to pass their current checks.

- [ ] Add deployment-contract tests: a direct nested job URL renders or signs in with the same return path; anonymous API requests are denied; a missing DB binding gives a controlled service error; empty accounts show useful empty states rather than samples.
- [ ] Extend CI to install, build and test `pipeline/` alongside the existing frontend and Python checks. Run the complete required checks once after final changes; expected outcome is all relevant tests passing and successful production bundles.
- [ ] Open the existing Site through its source workflow, preserve project identity and audience, port the completed starter application into that checkout, and generate/validate migrations. Do not create another Site. Preserve the private local reference template outside the publish artifact.
- [ ] Apply local migration verification, build and package with the supported Sites helpers, publish, and wait for a successful native deployment result. Check authenticated persistence using the supported app surface when available; if live verification is blocked, report that limit rather than claiming it passed.
- [ ] Update the existing draft PR, attach it if needed, update TODO completion states, and return the deployed URL with a concise list of working features and the remaining Stage 2/3 integrations.

## Self-review and handoff

The plan covers Stage 1's durable records, job-linked existing resume workflow, application dates/statuses, ownership and truthful integration states. Stage 2's automated 48-hour discovery, AI generation and formatted template export, and Stage 3's Drive and outreach remain in the approved product design and TODO for subsequent plans. Each of the five Review Focus cases has a named owning task and test.

Recommended execution: **Native**, implementing these five dependent tasks in this chat followed by an independent whole-change review. Their contracts are tightly connected, and one implementer can carry those decisions through without repeated handoffs.
