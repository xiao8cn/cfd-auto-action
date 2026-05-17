# Runner Worker Governance Design

## Scope

This phase turns the existing runner worker from a triggerable queue processor into an observable and recoverable operating surface. It keeps the current synchronous API and local worker loop, and adds only the smallest durable controls needed by analysts/operators.

## Features

- Persist one `runner_worker_executions` record per `runDueQueueItems` call.
- Record trigger source, selected queue item ids, summary counts, started/ended timestamps, status, and error text.
- Expose recent worker executions in the dashboard Batch Runs panel.
- Extend worker health with stale running queue item count.
- Add queue item governance actions:
  - `requeue`: reset item to `queued`, clear backoff/error, reset attempts, and allow worker selection.
  - `retry-now`: clear `next_run_at` for retryable failed items while preserving attempts.
  - `cancel`: mark item `cancelled` and clear backoff.
- Keep batch status refreshed after every governance action.

## Data Model

Add `runner_worker_executions`:

- `id`
- `trigger_type`: `manual | api | worker-loop | worker-once | scheduled`
- `status`: `running | completed | failed`
- `started_at`, `ended_at`
- `selected_queue_item_ids`
- `summary_json`
- `error`
- `operator`
- `payload`

No browser session, artifact, or KYC material is stored in this table.

## APIs

- `GET /api/runner-worker/health` keeps returning worker counters.
- `POST /api/runner-worker/run-once` writes an execution log.
- `PATCH /api/run-queue/[id]` performs `requeue`, `retry-now`, or `cancel`.

## UI

Batch Runs remains the primary operating surface. It adds:

- stale running count in worker health.
- latest worker execution records.
- item-level requeue/retry-now/cancel controls for failed/running/queued items.

## Verification

- Unit tests for stale-running health and execution summary.
- Store/API tests for execution log creation and queue item governance actions.
- E2E smoke assertion that dashboard shows worker execution/governance labels.
- Full checks: `npm run test`, `npm run lint`, `npm run build`, `npx playwright test`.
