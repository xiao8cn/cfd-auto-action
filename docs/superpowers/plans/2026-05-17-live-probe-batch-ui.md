# Live-Probe Batch UI Implementation Plan

## Goal

Let operators create either mock or live-probe manual batches from the dashboard Batch Runs panel.

## Tasks

- [x] Add an E2E visibility check for batch mode controls.
- [x] Add a compact mode selector to Batch Runs.
- [x] Pass the selected mode to `/api/run-batches`.
- [x] Add an E2E request-body check for live-probe mode.
- [x] Run full verification and commit this UI slice.

## Verification

- `npx playwright test tests/e2e/dashboard.spec.ts --grep "manual batch creation"`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
