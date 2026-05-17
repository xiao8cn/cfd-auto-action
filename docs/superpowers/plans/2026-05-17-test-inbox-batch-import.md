# Test Inbox Batch Import Implementation Plan

## Goal

Move email verification assistance from one-task manual import toward batch operator workflow for open email checkpoints.

## Tasks

- [x] Add a pure batch import planner for open email tasks.
- [x] Skip non-email tasks, non-open tasks, and tasks that already have evidence.
- [x] Add store support for importing evidence for all open email tasks from one authorized JSONL source.
- [x] Add `POST /api/test-inbox/import-open-email-tasks`.
- [x] Record security audit events for batch imports.
- [x] Add Human Task Queue UI action for batch import.
- [x] Add i18n copy for English and Chinese UI.
- [x] Add targeted unit/API tests.
- [x] Run full verification and commit this email assistance slice.

## Verification

- `npm run test -- src/lib/test-inbox.test.ts 'src/app/api/test-inbox/import-open-email-tasks/route.test.ts'`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
