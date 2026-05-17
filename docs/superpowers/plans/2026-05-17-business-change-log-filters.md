# Business Change Log Filters Plan

## Steps

1. Add an E2E test that creates business diffs and opens `/business-diffs` with filter query params.
2. Implement the standalone Business Change Log route.
3. Add severity, decision, stage, and category filters with accessible labels.
4. Render filtered business diff cards with broker/run links and existing decision actions.
5. Add dashboard entry point into the full log.
6. Run targeted E2E, then full test, lint, build, and Playwright verification.

## Verification

- `npx playwright test tests/e2e/dashboard.spec.ts -g "business change log filters latest business diffs"`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
