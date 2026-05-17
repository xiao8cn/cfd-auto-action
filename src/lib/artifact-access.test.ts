import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { artifactContentType, evaluateArtifactAccess, resolveArtifactPath } from "@/lib/artifact-access";
import type { Artifact } from "@/lib/types";

const originalArtifactRoot = process.env.ARTIFACT_ROOT;

afterEach(() => {
  process.env.ARTIFACT_ROOT = originalArtifactRoot;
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

describe("artifact access", () => {
  it("resolves only artifacts inside ARTIFACT_ROOT", () => {
    process.env.ARTIFACT_ROOT = "/tmp/artifacts";

    expect(resolveArtifactPath(artifact({ uri: "/tmp/artifacts/run-1/official-site.png" }))).toBe(
      path.resolve("/tmp/artifacts/run-1/official-site.png"),
    );
    expect(resolveArtifactPath(artifact({ uri: "/tmp/secret.png" }))).toBeUndefined();
  });

  it("does not expose skipped sensitive artifacts", () => {
    process.env.ARTIFACT_ROOT = "/tmp/artifacts";

    expect(
      resolveArtifactPath(
        artifact({
          privacy: "skipped-sensitive",
          uri: undefined,
          skippedReason: "Sensitive page",
        }),
      ),
    ).toBeUndefined();
  });

  it("returns content types for previewable artifacts", () => {
    expect(artifactContentType(artifact({ kind: "screenshot" }))).toBe("image/png");
    expect(artifactContentType(artifact({ kind: "html-snapshot" }))).toBe("text/html; charset=utf-8");
    expect(artifactContentType(artifact({ kind: "console-log", uri: "/tmp/artifacts/run-1/live-probe-observation.json" }))).toBe("application/json; charset=utf-8");
  });

  it("allows sensitive raw artifacts only for test-only policy and operator roles", () => {
    expect(evaluateArtifactAccess({
      artifact: artifact({ privacy: "sensitive-raw" }),
      sensitiveArtifactPolicy: "allow-raw-test-only",
      context: { operator: "analyst", role: "operator", source: "api" },
    })).toMatchObject({
      allowed: true,
      status: 200,
    });

    expect(evaluateArtifactAccess({
      artifact: artifact({ privacy: "sensitive-raw" }),
      sensitiveArtifactPolicy: "redacted-only",
      context: { operator: "analyst", role: "operator", source: "api" },
    })).toMatchObject({
      allowed: false,
      reason: "sensitive-policy-denied",
    });

    expect(evaluateArtifactAccess({
      artifact: artifact({ privacy: "sensitive-raw" }),
      sensitiveArtifactPolicy: "allow-raw-test-only",
      context: { operator: "viewer", role: "viewer", source: "api" },
    })).toMatchObject({
      allowed: false,
      reason: "role-denied",
    });
  });
});
