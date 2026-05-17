# Test Inbox Import Implementation Plan

## Goal

Import authorized test inbox evidence from a controlled mailbox source and attach it to email human tasks.

## Steps

- [x] Add failing tests for JSONL mailbox parsing and newest matching broker message selection.
- [x] Add failing API route test for mailbox evidence import.
- [x] Implement JSONL parser and email-task message selector.
- [x] Implement store import function using `TEST_INBOX_JSONL` or request `sourcePath`.
- [x] Add import API route.
- [x] Add Run Detail import button and localized labels.
- [x] Document JSONL source format and safety boundary.
- [x] Run full verification and commit.
