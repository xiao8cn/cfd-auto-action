# Settings Security Headers Plan

## Steps

1. Add an E2E test that intercepts Settings PATCH and expects explicit security audit headers.
2. Confirm the test fails because headers are missing.
3. Add operator and role headers to Settings save requests.
4. Run targeted E2E, then full unit, lint, build, and Playwright verification before committing.

## Verification

- `npx playwright test tests/e2e/dashboard.spec.ts -g "settings save sends explicit security audit headers"`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
