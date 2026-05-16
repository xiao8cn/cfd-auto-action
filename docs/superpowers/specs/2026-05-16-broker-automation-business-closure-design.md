# Broker Automation Business Closure Design

Date: 2026-05-16

## Context

Otacation is a local/internal portal for monitoring broker onboarding flows. BestBrokers is not an automation target. The source target list comes from the BestBrokers CFD Brokers page at `https://www.bestbrokers.com/cfd-brokers/`, and automation targets are the licensed CFD broker websites listed there.

The current project already has a Next.js dashboard, PostgreSQL-backed data store, BestBrokers CFD source parsing, mock runs, a safe live probe, human tasks, artifact access controls, and basic change records. The next phase focuses on two missing closures:

- Automation execution closure: batch run, queue item, pause, human completion, resume, and final run outcome.
- Business analysis closure: baseline comparison and business-facing KYC/POA/deposit-gate change summaries.

The chosen approach is a balanced thin slice. Each layer gets the smallest useful implementation so the whole workflow is demonstrable end to end.

## Scope

This design covers the next phase only:

- Manual batch run as the primary trigger.
- Data model prepared for scheduled and BestBrokers-source-triggered runs later.
- Human-assisted account opening flow up to profile, suitability, KYC, POA, or deposit gate.
- Business/product-facing change analysis, not selector-maintenance reporting.
- Strict privacy controls for sensitive KYC/POA and identity verification pages.

Out of scope for this phase:

- Bypassing Cloudflare, CAPTCHA, sliders, email, MFA, liveness, KYC, or POA controls.
- Third-party CAPTCHA-solving or verification services.
- Full workflow engine adoption.
- Fully automated KYC document submission.
- Advanced pixel-perfect visual diffing.
- Cloud deployment or multi-tenant auth.

## Architecture

The next phase introduces six explicit boundaries.

### Target Source

BestBrokers CFD Brokers remains the source of broker target candidates, ranking context, and CFD license/regulator metadata. Targets stay editable because official URLs, jurisdiction entities, and onboarding paths can change.

Analysts can confirm, mark for review, enable, or disable a broker target. Live automation should prefer confirmed targets, but manual test runs may still allow pending targets for exploration.

### Run Queue

Runs should no longer be modeled only as direct API calls. A batch represents one analyst request to run multiple brokers. Each broker becomes a queue item.

The first implementation can execute queue items synchronously from API/UI actions, but the model must support later worker scheduling:

- `manual`: analyst-created batch.
- `scheduled`: future daily or weekly automation.
- `source-change`: future trigger when the BestBrokers CFD page changes.

Queue item failure does not fail the whole batch. A batch can complete with pauses or partial failures.

### Worker / Runner Session

The runner executes broker flow scripts and emits normalized events. It should not write UI state directly. Events materialize into runs, flow steps, artifacts, human tasks, business snapshots, and diffs.

The first live depth is human-assisted account opening:

- The runner navigates to the official site.
- It identifies the registration entry.
- It enters or observes the registration path only where safe and authorized.
- When defensive verification or manual verification appears, it pauses and creates a human task.
- It never bypasses verification controls.

### Resume Checkpoint

Completing a human task should create a resume checkpoint. This is the handoff between operator action and runner continuation.

A resume checkpoint records:

- The run and broker.
- The human task that unlocked it.
- The stage to resume from.
- Browser session reference.
- Operator and audit trail.
- Consumption status.

The first implementation may simulate continuation after a checkpoint. The model should still match the later persistent-browser-context implementation.

### Evidence Store

Artifacts remain non-sensitive by default and must be policy-checked before persistence. Evidence can include:

- Non-sensitive screenshot.
- HTML snapshot.
- Text snapshot.
- Console or network summary.
- Redacted metadata.

Sensitive pages do not persist raw screenshots or raw identity/POA material. They record status, field schema, document type requirements, blocker reason, operator notes, and skipped/redacted artifact metadata.

### Business Analysis

Business analysis converts run outputs into broker-level change summaries for product and business stakeholders. It focuses on competitive onboarding/KYC/POA friction, not script maintenance.

The detector compares the current comparable run against the latest successful comparable baseline. If no baseline exists, it creates an initial business profile and avoids high-severity diff noise.

## Data Model

Reuse existing tables where possible:

- `broker_targets`
- `automation_runs`
- `flow_steps`
- `human_tasks`
- `artifacts`
- `change_records`

Add these models.

### RunBatch

Represents one batch request.

Fields:

- `id`
- `name`
- `triggerType`: `manual | scheduled | source-change`
- `status`: `queued | running | paused | completed | completed-with-pauses | partial-failed | failed | cancelled`
- `requestedBrokerIds`
- `startedAt`
- `endedAt`
- `createdBy`
- `summary`
- `payload`

### RunQueueItem

Represents one broker execution inside a batch.

Fields:

- `id`
- `batchId`
- `brokerId`
- `runId`
- `status`: `queued | running | paused | completed | failed | skipped | cancelled`
- `priority`
- `attempts`
- `nextRunAt`
- `lastError`
- `payload`

### ResumeCheckpoint

Represents a single-use continuation instruction after a human task.

Fields:

- `id`
- `runId`
- `humanTaskId`
- `brokerId`
- `resumeStage`
- `status`: `pending | consumed | cancelled | failed`
- `browserSessionRef`
- `operator`
- `createdAt`
- `consumedAt`
- `auditTrail`
- `payload`

### StepBusinessSnapshot

Stores structured business findings for each stage.

Fields:

- `id`
- `runId`
- `stepId`
- `stage`
- `snapshotJson`
- `sensitivity`: `non-sensitive | redacted | sensitive-skipped`
- `comparableHash`
- `createdAt`

Example `snapshotJson` keys:

- `requiredFields`
- `optionalFields`
- `documentsRequested`
- `countryRestrictions`
- `accountTypeOptions`
- `suitabilityQuestions`
- `depositGateState`
- `manualBlockerReason`
- `operatorNotes`

### BusinessDiff

Stores business-facing before/after differences.

Fields:

- `id`
- `brokerId`
- `baselineRunId`
- `currentRunId`
- `stage`
- `category`: `signup-fields | email-verification | profile | suitability | kyc | poa | deposit-gate | country-restriction | regulator-source`
- `severity`: `low | medium | high`
- `title`
- `summary`
- `beforeJson`
- `afterJson`
- `evidenceArtifactIds`
- `decision`: `new | accepted | ignored | needs-follow-up`
- `notes`
- `createdAt`

Existing `change_records` can either be replaced by `business_diffs` in the UI or kept as a compatibility projection. The recommended implementation is to add `business_diffs` and later migrate `change_records` usage.

## API Design

### `POST /api/run-batches`

Creates a manual batch.

Request:

- `name`
- `brokerIds`
- `mode`: `mock | live-probe | assisted`

Response:

- `batch`
- `queueItems`

### `GET /api/run-batches`

Lists batches with aggregate counts:

- queued
- running
- paused
- completed
- failed

### `POST /api/run-queue/:id/start`

Starts or retries a queue item. The first phase can execute synchronously. Later it can enqueue work for a separate worker.

### `POST /api/human-tasks/:id/complete`

Extends the existing endpoint. It should:

- Mark the human task complete.
- Append operator audit detail.
- Create a pending resume checkpoint.
- Return both the task and checkpoint.

### `POST /api/resume-checkpoints/:id/run`

Consumes a checkpoint once. It appends resumed steps, business snapshots, and business diffs.

Duplicate consumption returns a clear conflict response.

### `GET /api/brokers/:id/business-profile`

Returns the broker's current business profile:

- latest comparable run
- baseline run
- stage summaries
- open human tasks
- recent business diffs

### `GET /api/business-diffs`

Supports filters:

- broker
- stage
- severity
- decision
- date range

### `PATCH /api/business-diffs/:id`

Updates decision and notes.

## UI Design

The UI should remain a dense operational dashboard. It should not become a marketing page.

### Dashboard

Show:

- Current batch health.
- Open human tasks.
- Paused queue items.
- Failed queue items.
- High-severity business changes.
- BestBrokers CFD source freshness.

### Broker Matrix

Upgrade from simple status dots into a business comparison table:

- Broker rows.
- Columns: signup, email, profile, suitability, KYC, POA, deposit gate.
- Each cell shows latest status, recent change count, and whether review is needed.
- Clicking a broker opens broker detail.

### Batch Runs

New page for:

- Creating manual batch runs.
- Selecting all enabled brokers or a subset.
- Viewing queue item state.
- Starting, retrying, skipping, or opening a queue item.

### Human Task Queue

Upgrade into an operator queue:

- Group by reason: email, captcha, cloudflare, slider, kyc, poa, manual-review.
- Show broker, run, stage, URL, browser session reference, and instructions.
- Allow operator notes.
- Complete task and create resume checkpoint.

### Run Detail

Move latest-run investigation into `/runs/:id`:

- Timeline.
- Business snapshots.
- Artifacts.
- Human tasks.
- Resume checkpoints.
- Diffs against baseline.

### Broker Detail / Business Profile

Create `/brokers/:id`:

- Current onboarding flow profile.
- KYC and POA requirement summary.
- Deposit gate position.
- Historical run list.
- Recent business diffs.
- Analyst decisions.

### Business Change Log

Business-facing diff review:

- Filter by broker, stage, severity, decision.
- Show before/after summary.
- Link evidence.
- Mark accepted, ignored, or needs follow-up.

## Primary Workflow

The first end-to-end workflow is:

1. Analyst opens Dashboard.
2. Analyst creates a manual batch for enabled CFD broker targets.
3. System creates one `RunBatch` and multiple `RunQueueItem` records.
4. Analyst starts queue items.
5. Runner creates run, steps, artifacts, business snapshots, and human tasks.
6. Operator handles a human task in the authorized browser session.
7. Operator marks the task complete and adds notes.
8. System creates a resume checkpoint.
9. Operator or worker consumes the checkpoint.
10. Runner appends resumed flow steps and business snapshots.
11. Business diff detector compares against baseline.
12. Business stakeholder reviews broker profile and change log.

## Error Handling

- Queue item failure should not fail the whole batch.
- Batch status should summarize mixed outcomes.
- Queue item retry increments `attempts` and stores `lastError`.
- Artifact capture failure should create an artifact error record or step note without failing the run unless evidence is mandatory for that stage.
- Resume checkpoint consumption must be single-use.
- Missing baseline creates an initial business profile, not a high-severity diff.
- Unknown severity defaults to `medium` and `needs-follow-up`.
- Database persistence should happen transactionally per materialized runner result.

## Safety And Privacy

Hard constraints:

- Do not bypass Cloudflare, CAPTCHA, sliders, email verification, MFA, liveness checks, KYC, or POA.
- Do not use third-party CAPTCHA-solving or verification services.
- Do not persist raw KYC/POA screenshots, identity documents, or proof-of-address documents.
- Do not store sensitive field values from real identities.

Sensitive stages may store:

- Stage status.
- Field schema.
- Required document type.
- Requirement copy in redacted or summarized form.
- Manual blocker reason.
- Operator notes.
- Skipped artifact metadata.

Artifact access remains restricted to the configured artifact root.

All complete, resume, retry, skip, and decision actions should be audit logged.

## Testing Strategy

Unit tests:

- Batch creation materializes one queue item per broker.
- Human task completion creates a resume checkpoint.
- Resume checkpoint can only be consumed once.
- Sensitive step policy prevents raw screenshot artifacts.
- Business snapshot hashing is stable for comparable content.
- Missing baseline creates initial profile.
- Baseline comparison creates expected business diffs.
- KYC, POA, and deposit gate changes classify severity correctly.

Integration tests:

- Create manual batch.
- Start queue item.
- Runner pauses on human task.
- Complete human task.
- Consume resume checkpoint.
- Generate business snapshot and diff.

E2E test:

- Dashboard opens.
- Create batch for one or more brokers.
- Start a queue item.
- See paused human task.
- Mark complete with notes.
- Resume.
- Open run detail.
- Confirm business diff is visible.

Operational checks:

- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`

## Implementation Order

1. Add schema, types, store functions, and API for `RunBatch` and `RunQueueItem`.
2. Add API and store support for `ResumeCheckpoint`.
3. Add `StepBusinessSnapshot` and safe snapshot extraction helpers.
4. Add baseline selection and `BusinessDiff` generation.
5. Add Batch Runs UI.
6. Upgrade Human Task Queue with notes and resume creation.
7. Add Run Detail page.
8. Add Broker Detail business profile.
9. Add Business Change Log filters and decisions.
10. Add E2E for the full thin-slice workflow.

## Acceptance Criteria

- A user can create a manual batch from enabled CFD brokers.
- A queue item can start a run and pause at an assisted checkpoint.
- Completing a human task creates a pending resume checkpoint.
- Consuming the checkpoint appends resumed steps and business snapshots.
- A business-facing diff or initial profile is created.
- Sensitive KYC/POA evidence is never stored as a raw screenshot.
- Business stakeholders can review broker-level KYC/POA/deposit-gate changes.
- Tests and build checks pass.
