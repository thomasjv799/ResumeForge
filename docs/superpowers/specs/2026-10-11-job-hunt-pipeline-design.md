# Job Hunt Pipeline — product design for review

## Agreed direction

Job Hunt Pipeline becomes the main application. ResumeForge remains its resume generator. The purpose is to reduce the daily work of finding openings, tailoring resumes, applying, tracking outcomes and contacting recruiters.

The primary workflow is **Find jobs → Prepare resume → Apply → Track → Reach out**. The user opens the employer's application through a direct link and uploads the prepared resume. Automatically submitting employer application forms is outside this brief.

This document specifies the complete direction and a staged delivery sequence. It does not claim these new integrations exist today. Implementation begins after design review.

## Current foundation

- React, TypeScript, Tailwind and Motion interface.
- Browser-local DOCX/TXT upload, animated extraction, explained structure checks and explicit permission before editing a text copy.
- Separate fictional sample workspace with suggested-edit acceptance and LaTeX export.
- Python services for LaTeX parsing and job-description extraction.
- A private hosted Site that currently serves the static frontend.
- The supplied professional Word template retained locally and excluded from published source and assets.

## Approaches considered

1. **Recommended: evolve the existing app in working stages.** Retain the current visual system and resume flow; introduce a persistent pipeline backend and add integrations behind clear connection states. This preserves useful work and makes failures traceable.
2. **Prototype the whole dashboard with sample data.** Fast to evaluate visually, but does not meet the requested automation or durable tracking. Keep samples only as an explicitly labelled demo.
3. **Replace the application with a separate automation platform.** Can centralize background tasks but adds a second product and duplicated configuration. Not selected for the first delivery.

## Navigation and daily experience

### Dashboard

Show the current search, last successful refresh, jobs returned, resumes ready, applications waiting for a response and outreach status. A prominent Find jobs action starts a search; per-job actions show real progress and errors.

### Find jobs

Inputs: role or keywords, location, remote preference and desired result count. Search only the last 48 hours. Display company, role, location, source publication time, source and direct application link.

The chosen count is a maximum, not a promise: requesting 20 jobs with only 7 eligible results shows 7 and explains why. Deduplicate before applying the limit. Exclude future timestamps and records without a reliable publication time from the fresh-results view. Track fetched time separately; fetching an old job must never make it appear newly posted. Preserve saved applications when search results change.

### Job workspace and Resume Generator

Each job opens its description, resume readiness and activity history. Upload or select a base resume, inspect parsed fields, generate suggested changes, review a diff, approve changes and export a distinct version for that job.

Carry over the existing explicit edit-permission gate. Source resumes and approved versions are immutable records; new changes create a new version. Never insert qualifications, employers, dates, achievements or numerical results absent from verified user facts. A missing qualification becomes a question or suggestion, not a fabricated claim.

Use the supplied professional template for formatted Word output after its mapping and rendering tests pass. Remove all instructional/example content during generation. Produce a readable PDF as a later export option. Describe checks as formatting or job-alignment checks; do not claim guaranteed ATS acceptance or hiring outcomes.

### Applications

Support Saved, Preparing, Ready to apply, Applied / waiting, Interviewing, Selected, Rejected and Withdrawn. Record application date, current status, notes, job URL and the exact submitted resume version. Opening Apply does not mark a job Applied; the user records completion after submitting on the employer site. Keep a dated status history rather than overwriting prior events.

Provide list and status-board views, filters and quick status updates. Search results and applications remain separate so the 48-hour discovery filter never hides historical applications.

### Resume library

Store original resumes and tailored versions linked to their jobs. Show version date, approval state, download action and Drive sync status. A failed Drive copy must not lose the version stored in the system or block a local download.

### Outreach

Import a recruiter list with name, email, company and optional related job. Validate and deduplicate addresses, generate individual drafts using verified user facts and relevant job context, and show the recipient and content before a campaign is enabled.

Once the user enables a campaign for a selected list and schedule, send automatically within those settings. Provide pause/cancel, daily limits, excluded recipients and a delivery log. Use queued, sending, sent, failed and delivery-unknown states. Retry safe failures without creating duplicate emails; a provider timeout with unknown delivery must not trigger an immediate duplicate send. No live outreach is sent as part of development or testing.

### Configuration

Group settings into Job source, Resume generation, Google Drive and Email. Show Not connected, Connected, Expired and Error states, a connection check and clear repair steps. Mask saved secrets; never place provider credentials in browser storage or the frontend bundle.

API-key providers use a protected server-side secret mechanism. Drive and mailbox access use the provider's supported account authorization rather than treating a generic API key as access to private files or email. Keep search count, role preferences, output folder and campaign settings editable separately from credentials.

## Proposed technical boundaries

Keep React, TypeScript, Tailwind and Motion. Add routes for Dashboard, Jobs, Resume Generator, Applications, Outreach and Configuration. Preserve reduced-motion support, visible focus, labelled controls and mobile layouts. Use empty states until real data is available; do not make sample jobs resemble live results.

The hosted static Site needs a server before persistent records, secrets or unattended tasks can work. For the existing Sites deployment, use a compatible TypeScript Worker backend, structured storage for records and file storage for resume artifacts. Keep the existing Python APIs available for local development; do not assume a Python or browser-scraping process can run inside the hosted Worker.

Keep integrations behind provider adapters:

- Job discovery returns normalized jobs, publication timestamps, provider IDs and pagination state.
- Resume generation consumes a verified base profile and job description, returning proposed edits with source references.
- Export consumes approved content and template mapping, producing a stored artifact.
- Drive copies a stored artifact and records the returned file ID.
- Email sends a campaign message with a stable internal message ID and records provider delivery state.

An unavailable connection disables its dependent action and explains the missing setup. Manual job entry and application tracking remain usable without paid providers. Provider choices and account connections are configured when their integration stage is implemented, rather than presenting nonfunctional credentials fields in stage one.

## Records and isolation

Core records: search preferences, search runs, jobs, base resumes, parsed profiles, proposed edits, resume versions, applications, status events, recruiter contacts, campaigns, messages, integration connection metadata and background task runs.

Every record belongs to the signed-in user. Validate ownership on every server read, write and file download. File keys are derived from server-owned records. Connection metadata contains status and identifiers, not secret values returned to the browser. Allow users to delete stored resumes, contacts and application records.

Background tasks have stable IDs, queued/running/succeeded/failed states, attempt counts and concise error details. Duplicate clicks or retries must not create duplicate applications, resume versions, Drive files or messages. Search and generation errors must leave existing saved work intact.

## Delivery sequence

### Stage 1 — pipeline foundation

Deliver the main application shell, navigation, persistent job records with manual entry, application status tracking, resume-generator integration and job-linked resume references. Replace the main dashboard without removing the existing resume intake workflow. Add real storage and user isolation before describing records as saved across sessions.

Acceptance: a user adds a job, opens its application link, prepares a resume through the existing flow, records an application date/status and sees that record after reloading. Opening the Apply link alone never records an application. Different users cannot read each other's records. No demo or disconnected integration appears operational.

### Stage 2 — fresh jobs and tailored artifacts

Connect a job data source and a resume-generation provider, add search preferences and background discovery, enforce the 48-hour window and requested maximum, implement factual rewrite review and formatted Word generation using the retained template. Store approved generated files and versions in the system.

Acceptance: boundary tests cover timestamps, missing dates, timezones, deduplication and short result sets. Suggested edits cannot silently become accepted facts. Generated Word files contain the user's approved content and no template examples; inspect rendered output for representative short and long resumes. Provider failure remains visible and recoverable.

### Stage 3 — Drive and outreach

Add Drive account connection, folder choice and retryable file synchronization. Add recruiter import, personalized drafts, campaign enablement, scheduling, limits, pause and delivery records.

Acceptance: revoked connections have a repair state; Drive retries reuse the same artifact identity; paused campaigns stop unsent work; excluded contacts are never sent mail; duplicate task execution does not duplicate sends. Validate with test providers and explicit test recipients before enabling a real campaign.

## Verification and limits

Retain current frontend and backend tests. Add tests around ownership, persistence, job freshness, state transitions, approved-content export and task idempotency. Check the expanded interface on mobile and desktop, keyboard navigation, reduced motion and error states. The prior browser verification block remains a known limitation until a supported browser session succeeds.

This scope adds application tracking and recruiter outreach, not autonomous employer-form submission. The current plain-text editor is a foundation, not a completed tailored-resume service. Google Drive, automated discovery, AI generation and email remain disconnected until their respective provider integrations are implemented and configured.
