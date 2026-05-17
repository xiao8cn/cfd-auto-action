import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  artifactObjectKey,
  parseS3ArtifactUri,
  resolveLocalArtifactPath,
  storageConfigFromEnv,
} from "@/lib/artifact-storage";
import type { Artifact } from "@/lib/types";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

function artifact(patch: Partial<Artifact>): Artifact {
  return {
    id: "artifact-1",
    runId: "run-1",
    stepId: "step-1",
    kind: "screenshot",
    privacy: "non-sensitive",
    uri: "/tmp/artifacts/run-1/official-site.png",
    createdAt: "2026-05-16T00:00:00.000Z",
    retentionDays: 30,
    ...patch,
  };
}

describe("artifact storage", () => {
  it("builds object storage config from MinIO-compatible env", () => {
    process.env.ARTIFACT_STORAGE_DRIVER = "s3";
    process.env.ARTIFACT_S3_BUCKET = "otacation-artifacts";
    process.env.ARTIFACT_S3_ENDPOINT = "http://127.0.0.1:9000";
    process.env.ARTIFACT_S3_REGION = "us-east-1";
    process.env.ARTIFACT_S3_ACCESS_KEY_ID = "otacation";
    process.env.ARTIFACT_S3_SECRET_ACCESS_KEY = "local-only";

    expect(storageConfigFromEnv()).toMatchObject({
      driver: "s3",
      bucket: "otacation-artifacts",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      forcePathStyle: true,
    });
  });

  it("parses s3 artifact URIs and creates stable object keys", () => {
    expect(parseS3ArtifactUri("s3://otacation-artifacts/runs/run-1/official-site.png")).toEqual({
      bucket: "otacation-artifacts",
      key: "runs/run-1/official-site.png",
    });
    expect(artifactObjectKey({ runId: "run-1", fileName: "official-site.png" })).toBe("runs/run-1/official-site.png");
  });

  it("resolves only local file artifacts inside ARTIFACT_ROOT", () => {
    process.env.ARTIFACT_ROOT = "/tmp/artifacts";

    expect(resolveLocalArtifactPath(artifact({ uri: "/tmp/artifacts/run-1/official-site.png" }))).toBe(
      path.resolve("/tmp/artifacts/run-1/official-site.png"),
    );
    expect(resolveLocalArtifactPath(artifact({ uri: "s3://bucket/key.png" }))).toBeUndefined();
    expect(resolveLocalArtifactPath(artifact({ uri: "/tmp/secret.png" }))).toBeUndefined();
  });
});
