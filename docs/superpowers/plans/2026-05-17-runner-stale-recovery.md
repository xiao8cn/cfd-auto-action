# Runner Stale Recovery Implementation Plan

## Goal

Prevent queue items from being permanently stuck in `running` when a synchronous runner/API execution is interrupted.

## Tasks

- [x] Add failing tests for stale running selection and recovery planning.
- [x] Implement pure stale recovery helpers in `runner-worker`.
- [x] Wire run-once API to request stale recovery by default.
- [x] Add store recovery before due queue selection.
- [x] Persist recovered stale ids/counts in worker execution payload and summary.
- [x] Display recovered stale counts in the batch runs worker history.
- [x] Run full verification and commit this stale recovery slice.

## Verification

- `npm run test -- src/lib/runner-worker.test.ts src/app/api/runner-worker/run-once/route.test.ts`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
