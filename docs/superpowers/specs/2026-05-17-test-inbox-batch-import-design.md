# Test Inbox Batch Import Design

## Context

Email verification remains a human-assisted checkpoint. The system may use only authorized test inbox exports controlled by the operator. The previous workflow allowed importing evidence for one human task at a time, which is inefficient when several broker runs are paused on email verification.

## Decision

- Add a batch import path for open email human tasks.
- The source remains `TEST_INBOX_JSONL` or an operator-provided local JSONL path.
- Each open email task is matched against authorized mailbox messages by broker id/name tokens and verification evidence.
- Tasks are skipped when they are not open email checkpoints, already have inbox evidence, or have no matching message.
- Imported evidence remains redacted in previews: codes and verification links are not exposed as raw body text.
- Batch import records a security audit event with the operator from `x-otacation-operator`.

## API

- `POST /api/test-inbox/import-open-email-tasks`
- Body:
  - `sourcePath?: string`
  - `operator?: string`
- Returns:
  - `status`
  - `sourcePath`
  - `scannedTasks`
  - `imported`
  - `skipped`
  - `securityAudit`

## UI

The Human Task Queue includes a batch import control. It accepts a JSONL path or falls back to `TEST_INBOX_JSONL`.

## Safety Boundary

This feature does not access personal inboxes, bypass email verification, or click verification links. It only imports evidence from an authorized test mailbox export so an operator can continue the assisted flow.
