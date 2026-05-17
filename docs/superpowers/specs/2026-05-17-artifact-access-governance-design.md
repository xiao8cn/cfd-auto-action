# Artifact Access Governance Design

## Context

Artifacts can be stored locally or through S3/MinIO-compatible object storage. KYC/POA raw screenshots are allowed in the controlled test environment, but access still needs an auditable policy boundary.

## Decision

- Add explicit artifact read policy evaluation before reading bytes.
- Non-sensitive and redacted artifacts are viewable when a URI exists.
- Skipped/expired sensitive artifacts are not viewable.
- `sensitive-raw` artifacts are viewable only when:
  - `sensitiveArtifactPolicy` is `allow-raw-test-only`
  - requester role is not `viewer`
- Every artifact read attempt records `security_audit_events`:
  - allowed reads
  - denied reads
  - missing artifacts
  - missing/unreadable backing files or objects
- The policy applies equally to local files and MinIO/S3 object URIs because it runs before storage-driver reads.

## Safety Boundary

This does not change capture policy. It governs access to already-created artifacts and preserves the controlled test-only raw KYC/POA allowance.

## Follow-Up

- Add signed URL handoff for direct MinIO downloads if analysts need object-store-native access.
- Add dashboard filtering for recent artifact access denials.
