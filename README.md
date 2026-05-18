# Otacation

Local/internal portal for BestBrokers-driven broker onboarding research.

BestBrokers CFD Brokers page (`https://www.bestbrokers.com/cfd-brokers/`) is the ranking, broker-information, and CFD license/regulator source. The automation target pool is derived from the licensed CFD broker websites listed on that page, not from All Brokers or a Top 20 cutoff.

## Run locally

```bash
cp .env.example .env.local
docker compose up -d postgres minio
npm install
npm run dev
```

Open `http://127.0.0.1:3100`.

## Local Runtime

The local runtime is designed for internal/test use:

- `postgres`: primary application database.
- `minio`: local S3-compatible artifact storage for screenshots, HTML snapshots, and visual-diff artifacts when `ARTIFACT_STORAGE_DRIVER=s3`.
- `app`: optional containerized Next.js app service. During active development, running `npm run dev` on the host is usually faster.

Verification commands:

```bash
npm run test
npm run lint
npm run build
npx playwright test
```

To inspect or clear local run/test data:

```bash
npm run data:reset
npm run data:reset -- --confirm
```

The confirmed reset clears automation runs, flow steps, human tasks, browser sessions, artifact metadata, queues, audit rows, assisted observations, inbox evidence, snapshots/diffs, and local runtime files under `artifacts/`, `browser-sessions/`, and `test-results/`. It preserves broker source/config tables: `broker_targets`, `bestbrokers_snapshots`, and `automation_settings`.

## Artifact storage

Artifact storage supports two drivers:

- `ARTIFACT_STORAGE_DRIVER=file` stores artifact files under `ARTIFACT_ROOT` and records local file paths in Postgres. This is the default for host-based development.
- `ARTIFACT_STORAGE_DRIVER=s3` uploads generated artifacts to a MinIO/S3-compatible bucket and records `s3://bucket/key` URIs. The artifact API reads those objects back through server-side credentials, so browser pages still use `/api/artifacts/:id`.

Local MinIO runs with Docker Compose:

```bash
docker compose up -d postgres minio minio-init
ARTIFACT_STORAGE_DRIVER=s3 npm run dev
```

The Compose stack creates the `otacation-artifacts` bucket through `minio-init`. The MinIO console is available at `http://127.0.0.1:9001` with the local-only credentials from `.env.example`.

## BestBrokers source refresh

The dashboard source action refreshes `https://www.bestbrokers.com/cfd-brokers/`, persists the new source snapshot, records rank/regulator/official-URL target changes, and creates a `source-change` run batch for runnable changed broker targets. Removed targets are recorded as source changes for analyst review but are not queued for official-site automation because there is no current BestBrokers target to run.

## Runner worker

Queue execution can be triggered from the dashboard, via `POST /api/runner-worker/run-once`, or as a local loop:

```bash
npm run worker
```

For one-shot local verification:

```bash
npm run worker:once
```

Failed queue items are retried with exponential backoff through `next_run_at`. `RUNNER_WORKER_MAX_ATTEMPTS` controls when a failed item stops being selected by the worker. `RUNNER_WORKER_STALE_MS` controls the stale-running threshold used by health checks. The dashboard Batch Runs section and `GET /api/runner-worker/health` expose due, delayed, running, stale-running, paused, and exhausted-failure counts.

Each worker pass writes a `runner_worker_executions` audit row with trigger source, selected queue items, summary counts, and error state. Queue items can be requeued, retried immediately, or cancelled through the Batch Runs controls or `PATCH /api/run-queue/:id`.

For single-broker real calibration runs, use the live-probe runner:

```bash
npm run runner:live-probe -- plus500
```

You can pass multiple broker ids, for example `npm run runner:live-probe -- plus500 fusion-markets`. The command persists the run, prints run/task/browser-session summaries, and points the operator to `/tasks` or `/runs/<runId>` for same-session handoff. It still stops at Cloudflare, CAPTCHA, slider, email, MFA, liveness, KYC, and POA checkpoints; close the takeover to generate an observation draft, then save that draft as assisted observation evidence.

## Scheduled batches

Scheduled batch creation is safe to call from a local cron job:

```bash
curl -X POST http://127.0.0.1:3100/api/schedules/run-due
```

The endpoint interprets the configured cron expression in UTC for the supported daily/weekly subset, creates a batch only when the current due slot has not already been created, and records every decision in `scheduler_executions`. The Settings panel's "Create scheduled batch" button sends `force: true` for operator verification without waiting for the next due slot.

## Assisted observations

When a live probe pauses for an operator, the Run Detail human task panel can capture structured assisted-flow observations from the same browser session. Observations store stage, URL, requirement labels, document labels, blocker reason, and notes. They do not store entered field values, identity numbers, document contents, or uploaded files. KYC and POA observations are treated as redacted/sensitive metadata while raw screenshot policy remains controlled separately for authorized test runs.

## Test inbox assistance

Email verification remains a human-assisted checkpoint. For authorized test inboxes, set `TEST_INBOX_JSONL` to a local/内网 JSONL mailbox export. Each line should be a JSON object with `subject`, `text`, `html`, and optional `receivedAt`/`from`. The Run Detail email task can import the newest matching broker verification message, extract code/link evidence, and store only redacted preview metadata.

## Safety boundary

The runner does not bypass Cloudflare, CAPTCHA, sliders, MFA, email verification, liveness checks, KYC, or POA gates. Those events create human tasks and audit entries.

This test environment allows raw KYC/POA screenshots and visual diffs for authorized test identities and controlled research runs. Production or external deployments should switch sensitive artifact policy back to redacted/skipped storage.
# cfd-auto-action
