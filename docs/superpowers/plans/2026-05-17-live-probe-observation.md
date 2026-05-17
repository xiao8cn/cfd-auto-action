# Live Probe Observation Implementation Plan

## Goal

Make the real broker live probe more useful for deep automation work by recording ranked signup candidates, confidence, and profile maintenance guidance.

## Tasks

- [x] Add ranked signup candidate support to broker script profiles.
- [x] Add live probe observation type and pure summary builder.
- [x] Include observation labels on official-site flow steps.
- [x] Persist `live-probe-observation.json` as a non-sensitive run artifact.
- [x] Serve JSON artifacts with `application/json`.
- [x] Add targeted tests for profile hits, generic fallback, and JSON content type.
- [x] Run full verification and commit this real broker probe slice.

## Verification

- `npm run test -- src/lib/live-probe-runner.test.ts src/lib/broker-script-profiles.test.ts src/lib/artifact-access.test.ts`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
