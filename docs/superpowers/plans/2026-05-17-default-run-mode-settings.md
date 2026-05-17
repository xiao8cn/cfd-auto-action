# Default Run Mode Settings Implementation Plan

## Goal

Allow operators to change the default run mode used by scheduled and source-change batches from the Settings panel.

## Tasks

- [x] Add failing E2E coverage for saving `defaultRunMode`.
- [x] Add a Settings panel run mode select.
- [x] Include `defaultRunMode` in the settings PATCH payload.
- [x] Add API route assertion that the audited settings update preserves `defaultRunMode`.
- [x] Verify targeted E2E and API tests.
- [x] Run full verification and commit this settings slice.

## Verification

- `npx playwright test tests/e2e/dashboard.spec.ts --grep "default run mode"`
- `npm run test -- src/app/api/settings/route.test.ts`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
