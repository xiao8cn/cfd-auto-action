# Schedule Cron Settings Implementation Plan

## Goal

Allow operators to edit the schedule expression used by scheduled broker batches from the Settings panel.

## Tasks

- [x] Add failing E2E coverage for editing and saving `scheduleCron`.
- [x] Add schedule expression input to Settings.
- [x] Include `scheduleCron` in the settings PATCH payload.
- [x] Add API route assertion that audited settings update preserves `scheduleCron`.
- [x] Add automation settings normalization coverage for trimming schedule cron.
- [x] Run full verification and commit this scheduler settings slice.

## Verification

- `npx playwright test tests/e2e/dashboard.spec.ts --grep "schedule expression"`
- `npm run test -- src/app/api/settings/route.test.ts src/lib/automation-settings.test.ts`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
