# Scheduler Productionization Implementation Plan

## Objective

Make scheduled batch creation safe to call from a real cron loop by adding due checks, duplicate prevention, and audit visibility.

## Tasks

- [x] Add failing tests for schedule due-slot behavior.
- [x] Implement UTC daily/weekly cron decision logic.
- [x] Add scheduler execution types and schema.
- [x] Wire store scheduled batch creation through due decisions.
- [x] Add scheduler audit listing.
- [x] Update schedule API for GET audit and POST force/operator.
- [x] Update Settings UI to force manual scheduled verification and show recent scheduler executions.
- [x] Add route tests.
- [x] Run full verification.
- [x] Clean generated files and commit.

## Verification

```bash
npm run test -- src/lib/scheduled-runs.test.ts src/app/api/schedules/run-due/route.test.ts src/lib/store-schema.test.ts
npx tsc --noEmit --pretty false
npm run test
npm run lint
npm run build
npx playwright test
npm run worker:once
docker compose config
```
