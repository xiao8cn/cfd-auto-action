# Assisted Signup Preflight Implementation Plan

## Goal

Move priority broker assisted flows one step deeper by inspecting the discovered signup entry page before operator handoff, without submitting forms or bypassing defensive checks.

## Tasks

- [x] Add pure signup preflight classification for reached, blocked, and navigation-failed outcomes.
- [x] Map blocked preflight pages to the correct human task reason.
- [x] Navigate to signup URL for `assistedSignupHandoff` broker profiles.
- [x] Persist signup preflight step labels, notes, screenshot, and HTML artifacts.
- [x] Use the preflight final URL for browser session handoff.
- [x] Add targeted tests for preflight classification.
- [x] Run full verification and commit this assisted signup preflight slice.

## Verification

- `npm run test -- src/lib/live-probe-runner.test.ts`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
