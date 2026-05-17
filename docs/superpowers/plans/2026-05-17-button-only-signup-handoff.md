# Button-Only Signup Handoff Plan

## Steps

1. Add failing unit tests for button-only, `#`, and `javascript:` signup candidates.
2. Add failing observation coverage showing same-page assisted handoff URL.
3. Implement a helper that resolves non-navigable signup candidates to the current page.
4. Wire live probe detection and observations through the helper.
5. Verify targeted unit tests, then full test, lint, build, and Playwright before committing.

## Verification

- `npm run test -- src/lib/live-probe-runner.test.ts`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
