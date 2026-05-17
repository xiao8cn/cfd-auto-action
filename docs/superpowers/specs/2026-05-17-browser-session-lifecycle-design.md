# Browser Session Lifecycle Design

## Context

Real broker assisted flows depend on a persistent browser session that can be handed to an operator without bypassing Cloudflare, CAPTCHA, slider, email, MFA, KYC, POA, or liveness gates. The first implementation could prepare, open, and close a Playwright takeover, but it did not enforce session expiry or attach the request operator to the handoff audit trail.

## Decision

- A browser session can be opened only while it is not expired and is not in a terminal state.
- Terminal states are `completed`, `expired`, and `failed`.
- Expired sessions are rejected with `409` and marked `expired` in the store.
- `prepare` and `playwright` open modes both use the same lifecycle checks.
- Operator identity comes from `x-otacation-operator` through the existing security context.
- Open and close actions write `security_audit_events` in addition to the session-local `audit_trail`.
- Missing storage state is treated as a lifecycle failure, not as a partially opened session.

## Safety Boundary

This does not automate or bypass defensive verification. It only controls whether an already authorized assisted session may be opened for a human operator and records who attempted the action.

## Follow-Up

- Add durable active takeover metadata if multi-process headed browser takeover becomes required.
- Add session renewal only through explicit operator action and audit.
- Connect stale active takeover cleanup to worker governance once the worker runs continuously.
