# Runner Worker Governance Implementation Plan

## Goal

Add operational visibility and recovery controls for the runner worker without replacing the existing synchronous queue execution model.

## Steps

- [x] Add failing tests for stale running health and queue governance API.
- [x] Add `runner_worker_executions` schema and types.
- [x] Persist execution logs inside `runDueQueueItems`.
- [x] Add store functions to list worker executions and govern queue items.
- [x] Add API route for queue item governance actions.
- [x] Update dashboard Batch Runs UI with stale count, recent executions, and item controls.
- [x] Update README and E2E smoke checks.
- [x] Run full verification and commit.
