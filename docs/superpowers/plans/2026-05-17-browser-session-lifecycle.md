# Browser Session Lifecycle Implementation Plan

## Goal

Harden assisted browser session takeover so real broker assisted flows cannot reopen expired or terminal sessions and every operator handoff is auditable.

## Tasks

- [x] Add lifecycle tests for expired sessions and operator audit messages.
- [x] Add `BrowserSessionLifecycleError` with typed reasons and HTTP status mapping.
- [x] Enforce expiry and terminal-state checks before `prepare` and headed Playwright open.
- [x] Include operator identity in prepare/open/close audit messages.
- [x] Add store support for marking browser sessions as expired.
- [x] Update open API to use request security context, persist allowed/denied audit events, and return `409` for expired sessions.
- [x] Update takeover close API to use request security context and persist close audit events.
- [x] Run full verification and commit this lifecycle slice.

## Verification

- `npm run test -- src/lib/browser-session-takeover.test.ts 'src/app/api/browser-sessions/[id]/open/route.test.ts'`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
