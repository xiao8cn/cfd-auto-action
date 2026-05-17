# Security Audit And Policy Switching Implementation Plan

## Objective

Add a small but durable security/audit foundation and make sensitive artifact policy switching effective in assisted KYC/POA resume artifacts.

## Tasks

- [x] Add security context tests.
- [x] Implement `src/lib/security-context.ts`.
- [x] Add `security_audit_events` schema and store functions.
- [x] Record allowed/denied settings writes as security audit events.
- [x] Add security audit API.
- [x] Show recent security audit events in Settings UI.
- [x] Pass current `sensitiveArtifactPolicy` into assisted resume artifact generation.
- [x] Add assisted artifact policy regression test.
- [x] Run full verification.
- [x] Clean generated files and commit.

## Verification

```bash
npm run test -- src/lib/security-context.test.ts src/lib/assisted-artifacts.test.ts src/app/api/settings/route.test.ts src/app/api/security-audit/route.test.ts src/lib/store-schema.test.ts
npx tsc --noEmit --pretty false
npm run test
npm run lint
npm run build
npx playwright test
npm run worker:once
docker compose config
```
