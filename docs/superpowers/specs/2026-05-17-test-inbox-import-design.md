# Test Inbox Import Design

## Scope

This slice upgrades email verification assistance from manual paste-only evidence to controlled mailbox import for authorized test inboxes.

## Source

The first source is a local/内网 JSONL mailbox export referenced by `TEST_INBOX_JSONL` or by a request-provided `sourcePath`.

Each line is a JSON object:

```json
{"subject":"Verify your Plus500 account","text":"Code 123456...","html":"","receivedAt":"2026-05-17T10:00:00.000Z","from":"noreply@example.test"}
```

This keeps credentials and provider integration out of the app while preserving the ingestion contract needed for later IMAP/API adapters.

## Matching

For an email human task, the importer:

- parses JSONL messages.
- extracts verification links and six-digit codes.
- requires broker id/name/token presence in subject/text/html.
- selects the newest matching message by `receivedAt`.
- writes normal `test_inbox_evidence`.

The importer never clicks verification links, logs into mailboxes, bypasses MFA, or auto-completes broker email verification.

## API/UI

- `POST /api/human-tasks/:id/inbox-evidence/import`
- Run Detail email tasks get an "Import mailbox evidence" action.

## Verification

- Unit tests cover JSONL parsing and newest broker-message selection.
- API route tests cover import request wiring.
- Full verification remains `npm run test`, `npm run lint`, `npm run build`, and `npx playwright test`.
