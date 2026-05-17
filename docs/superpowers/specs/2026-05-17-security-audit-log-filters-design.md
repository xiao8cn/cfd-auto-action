# Security Audit Log Filters Design

## Objective

Expose durable security audit events as a full operational review surface instead of only a short Settings preview.

## Scope

- Add `/security-audit` as a standalone security audit log.
- Support GET filters for outcome, role, source, and resource type.
- Show filtered count versus total loaded audit events.
- Link Settings to the full audit log.
- Keep the existing audit event schema and security-context behavior.

## Safety

The page only reads audit metadata. It does not expose credentials, raw identity material, mailbox bodies, or artifact bytes.

## Evidence Sources

- `security_audit_events`
- `/api/settings` allowed and denied writes
- Artifact access audit records
- Test inbox and browser-session audit records
