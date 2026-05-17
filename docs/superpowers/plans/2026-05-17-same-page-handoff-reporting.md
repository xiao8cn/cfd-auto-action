# Same-Page Handoff Reporting Plan

## Steps

1. Add failing runner coverage for same-page signup handoff labels on assisted handoff steps.
2. Add failing reporting coverage for signup preflight `samePageHandoff`.
3. Propagate same-page handoff state from live probe detection into `buildSignupHandoffPlan`.
4. Add report JSON, CSV, Markdown, dashboard metric, and highlight output.
5. Verify targeted unit tests, then full test, lint, build, and Playwright before committing.

## Verification

- `npm run test -- src/lib/live-probe-runner.test.ts src/lib/reporting.test.ts src/app/api/reports/summary/route.test.ts`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
