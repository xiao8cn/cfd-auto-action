# MinIO Artifact Storage Implementation Plan

## Objective

Add a formal artifact storage adapter so local file storage and MinIO/S3-compatible storage share one write, read, and retention cleanup contract.

## Tasks

- [x] Add `@aws-sdk/client-s3`.
- [x] Add artifact storage unit tests for env config, S3 URI parsing, stable object keys, and local path containment.
- [x] Implement `src/lib/artifact-storage.ts`.
- [x] Route artifact API reads through the storage adapter.
- [x] Route retention cleanup through the storage adapter.
- [x] Route assisted-flow screenshots through the storage adapter.
- [x] Route screenshot diff reads and generated diff HTML through the storage adapter.
- [x] Route live probe screenshot and HTML snapshot writes through the storage adapter.
- [x] Add `.env.example`, Docker Compose, and README configuration for MinIO mode.
- [x] Run targeted tests.
- [x] Run full verification.
- [ ] Clean generated files and commit.

## Verification

```bash
npm run test -- src/lib/artifact-storage.test.ts src/lib/artifact-access.test.ts src/lib/screenshot-diff.test.ts src/lib/assisted-artifacts.test.ts src/lib/live-probe-runner.test.ts
npx tsc --noEmit --pretty false
npm run test
npm run lint
npm run build
npx playwright test
npm run worker:once
docker compose config
```
