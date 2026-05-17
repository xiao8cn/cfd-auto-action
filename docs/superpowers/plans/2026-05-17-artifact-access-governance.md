# Artifact Access Governance Implementation Plan

## Goal

Add auditable access governance for local and MinIO/S3-compatible artifacts without removing the controlled test-only KYC/POA raw screenshot capability.

## Tasks

- [x] Add artifact access decision logic.
- [x] Deny skipped/expired sensitive artifacts.
- [x] Gate `sensitive-raw` reads on `allow-raw-test-only` and non-viewer role.
- [x] Record security audit events for artifact read allow/deny/missing outcomes.
- [x] Add route tests for allowed and denied reads.
- [x] Add policy unit tests.
- [x] Run full verification and commit this artifact governance slice.

## Verification

- `npm run test -- src/lib/artifact-access.test.ts 'src/app/api/artifacts/[id]/route.test.ts'`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
