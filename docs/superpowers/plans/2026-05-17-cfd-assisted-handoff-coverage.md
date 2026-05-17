# CFD Assisted Handoff Coverage Implementation Plan

## Goal

Make live-probe assisted signup handoff available for every explicit CFD broker profile in the current BestBrokers CFD target pool.

## Tasks

- [x] Add failing coverage test for all CFD profiles.
- [x] Keep generic fallback profile out of assisted handoff.
- [x] Default explicit CFD profiles to same-session signup handoff.
- [x] Verify broker profile and live-probe tests.
- [x] Run full verification and commit this coverage slice.

## Verification

- `npm run test -- src/lib/broker-script-profiles.test.ts src/lib/live-probe-runner.test.ts`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
