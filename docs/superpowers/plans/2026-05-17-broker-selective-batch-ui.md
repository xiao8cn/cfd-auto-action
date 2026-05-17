# Broker-Selective Batch UI Implementation Plan

## Goal

Allow operators to choose which enabled CFD brokers are included in a manual mock or live-probe batch.

## Tasks

- [x] Add failing E2E coverage for selected broker ids.
- [x] Pass broker id/name options into the Batch Runs panel.
- [x] Add select all, clear, and individual broker checkboxes.
- [x] Submit only selected broker ids.
- [x] Disable create when no broker is selected.
- [x] Run full verification and commit this UI slice.

## Verification

- `npx playwright test tests/e2e/dashboard.spec.ts --grep "selected broker ids"`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
