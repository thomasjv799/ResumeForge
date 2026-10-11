# Job Hunt Pipeline next steps

Job Hunt Pipeline is the main app; ResumeForge is its resume generator. The [product design](docs/superpowers/specs/2026-10-11-job-hunt-pipeline-design.md) is approved. The [foundation implementation plan](docs/superpowers/plans/2026-10-11-pipeline-foundation.md) is complete and published to the existing private Site.

## Pipeline delivery

- [x] Review the proposed design and prepare the foundation implementation plan.
- [x] Review the foundation plan and select its execution approach (direct implementation with an independent review).
- [x] Stage 1: main dashboard, navigation, durable job/application records, status history and existing resume workflow connected to jobs.
- [ ] Stage 2: configurable fresh-job discovery (last 48 hours, deduplication and requested count), factual resume tailoring, approved versions and formatted Word artifacts.
- [ ] Stage 3: Google Drive synchronization, recruiter import, unique drafts, configurable automatic campaigns and delivery tracking.
- [ ] Configuration: real provider connection checks, protected secrets, expired-connection recovery and campaign controls.

## Completed

- [x] React + TypeScript + Tailwind + Motion workspace.
- [x] Upload-first entry point with drag-and-drop and a sample workspace option.
- [x] Browser-local Word (.docx) and UTF-8 text extraction, file limits and recoverable errors.
- [x] Animated reading, extraction and structure-check stages; cancellation and reduced-motion support.
- [x] Results based on the uploaded text: five transparent structure checks, score and suggestions.
- [x] Explicit edit permission, read-only option, separate editable text copy, discard and text download.
- [x] Preserve the supplied Professional Resume Template locally; exclude the document from Git and Site assets.
- [x] Keep existing fictional sample edit-review flow and backend LaTeX parser.

## Next — highest priority

Stage 2 starts with a focused plan for job discovery and factual tailoring. Automated discovery, formatted Word output, Drive and email are not active yet.

- [ ] Template-based DOCX export. Use the retained reference at `private-reference/professional-resume-template.docx`; preserve fonts, spacing, layout and page breaks. Render and inspect the result before shipping.
- [ ] Map verified user fields into the template's contact header, professional overview, work experience, education and skills. Template instructions, example achievements, names and metrics must never become user facts.
- [ ] Add PDF extraction with scanned-document detection and clear OCR fallback.
- [ ] Let users supply a target job description; connect the existing JD extraction backend.
- [ ] Propose factual, job-specific rewrites after explicit permission, with a before/after view and per-edit accept, skip and undo.
- [ ] Validate evidence for every proposed achievement; ask for missing facts instead of inventing them.

## After the core flow

- [ ] Replace the heading-only structure heuristic with explained, tested job-alignment checks. Never present a simulated score as an ATS assessment.
- [ ] Review parsed fields before generating a formatted resume; handle tables, dates and multi-column reading order.
- [ ] Recompute analysis on a user-requested review of edits while retaining the original baseline.
- [x] Add explicit account saving of resume text with immutable versions and cascading job deletion.
- [ ] Define retention/expiry and account-wide export/deletion policy before broader rollout.
- [ ] Mobile, keyboard, screen-reader and Lighthouse checks in an available browser. Earlier automated browser access was blocked by an enforced policy; visual audits remain unverified.

## Current limits

Files parse in browser memory. Explicitly choosing Save to this job stores original and approved extracted text in the signed-in account. No AI requests occur. The score checks email and four section keywords, worth 20 points each; it does not assess writing quality or hiring outcomes. The editor downloads text, not a formatted Word file. The private template is a local reference, not yet a deployed template asset. The sample workspace uses fictional data and illustrative scores.
