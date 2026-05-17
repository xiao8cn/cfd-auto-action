# Email Evidence Completion Plan

## Steps

1. Add an E2E test that creates a mock email human task, attaches authorized inbox evidence, and expects a dedicated completion action.
2. Pass inbox evidence count from Dashboard and Run Detail into the human task action component.
3. Add the email-evidence completion button for open email tasks with evidence.
4. Submit a standardized completion note through the existing complete API.
5. Verify targeted E2E first, then run the full unit, lint, build, and Playwright checks before committing.

## Verification

- `npx playwright test tests/e2e/dashboard.spec.ts -g "email human task can be completed from attached inbox evidence"`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
