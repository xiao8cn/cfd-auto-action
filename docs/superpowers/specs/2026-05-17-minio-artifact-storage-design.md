# MinIO Artifact Storage Design

## Summary

Artifacts now need a storage boundary that works for both local files and S3-compatible object storage. The first production-facing target is local/内网 MinIO, while host development should remain file-based by default.

## Goals

- Keep existing artifact privacy and retention policies unchanged.
- Store generated screenshots, HTML snapshots, assisted-flow screenshots, and visual diff HTML through one adapter.
- Persist `s3://bucket/key` URIs when object storage is enabled.
- Serve both local and S3 artifacts through `/api/artifacts/:id`, so UI pages do not expose filesystem paths or object credentials.
- Let retention cleanup delete local files or S3 objects through the same API.

## Non-Goals

- No public bucket access.
- No signed browser upload flow in this phase.
- No cloud deployment configuration.
- No change to the current authorized-test policy that allows raw KYC/POA screenshots in this local environment.

## Configuration

Default local development:

```bash
ARTIFACT_STORAGE_DRIVER=file
ARTIFACT_ROOT=artifacts
```

MinIO/S3-compatible mode:

```bash
ARTIFACT_STORAGE_DRIVER=s3
ARTIFACT_S3_BUCKET=otacation-artifacts
ARTIFACT_S3_ENDPOINT=http://127.0.0.1:9000
ARTIFACT_S3_REGION=us-east-1
ARTIFACT_S3_ACCESS_KEY_ID=otacation
ARTIFACT_S3_SECRET_ACCESS_KEY=otacation-local-only
ARTIFACT_S3_FORCE_PATH_STYLE=true
ARTIFACT_S3_PREFIX=runs
```

## Storage Contract

- Write path: runner writes temporary local evidence, then `storeArtifactFile` either keeps the path for file mode or uploads and returns an `s3://` URI.
- Read path: artifact API calls `readArtifactBytes`; local paths are constrained to `ARTIFACT_ROOT`, and S3 reads require a matching configured bucket.
- Cleanup path: retention calls `deleteArtifactObject`, which returns deleted, missing, or not-viewable without exposing storage details to callers.
- Visual diff HTML references screenshots through `/api/artifacts/:id` instead of `file://` URLs.

## Safety

Object storage does not bypass any broker defense. Cloudflare, CAPTCHA, sliders, email, MFA, liveness, KYC, and POA remain human checkpoints. S3 credentials stay server-side; UI receives only app API artifact URLs.
