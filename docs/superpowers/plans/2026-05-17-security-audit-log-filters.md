# Security Audit Log Filters Plan

## Steps

1. Add an E2E test that creates a settings security-policy audit event and opens `/security-audit` with filter query params.
2. Implement the standalone security audit route.
3. Add outcome, role, source, and resource type filters with accessible labels.
4. Render filtered audit cards with operator, action, resource, outcome, role, source, and summary.
5. Add a Settings panel link to the full audit log.
6. Run targeted E2E, then full test, lint, build, and Playwright verification before committing.

## Verification

- `npx playwright test tests/e2e/dashboard.spec.ts -g "security audit log filters settings policy events"`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
