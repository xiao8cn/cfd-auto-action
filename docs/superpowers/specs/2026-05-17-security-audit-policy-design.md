# Security Audit And Policy Switching Design

## Summary

The portal already stored `operator` strings and local audit trails on several records, but it did not have a shared security context or a durable security audit stream. Sensitive artifact handling also had a gap: assisted resume screenshots always allowed raw KYC/POA evidence even when settings were changed.

## Goals

- Add a normalized `SecurityContext` for API/UI actions.
- Support simple roles: `viewer`, `operator`, `admin`, and `system`.
- Preserve local-first behavior by treating `local-operator` as an admin-compatible local operator.
- Record settings and security policy changes in durable `security_audit_events`.
- Expose recent security audit events through API and Settings UI.
- Make `sensitiveArtifactPolicy` actually control assisted KYC/POA artifact persistence.

## Behavior

- Settings writes require admin/system/local operator capability.
- Header `x-otacation-operator` is authoritative over body `updatedBy`.
- Header `x-otacation-role` can mark a caller as `viewer`, `operator`, `admin`, or `system`.
- Denied settings writes create a denied security audit event when possible.
- Assisted resume artifact generation uses current automation settings:
  - `allow-raw-test-only`: raw KYC/POA screenshots can be stored for authorized test runs.
  - `redacted-only` or `skip-raw`: sensitive screenshot artifacts are recorded as skipped metadata.

## Non-Goals

- No external identity provider.
- No session login flow.
- No multi-tenant RBAC.
- No change to the rule that broker defensive checks are never bypassed.

This phase provides the local/internal audit and policy boundary that later auth can enforce more strictly.
