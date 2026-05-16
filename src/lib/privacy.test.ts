import { describe, expect, it } from "vitest";
import { createArtifactPolicy, isSensitiveStep } from "@/lib/privacy";

describe("artifact privacy policy", () => {
  it("detects KYC and POA pages as sensitive", () => {
    expect(isSensitiveStep({ stage: "kyc", url: "https://broker.test/identity-verification" })).toBe(true);
    expect(isSensitiveStep({ stage: "official-site", url: "https://broker.test/proof-of-address" })).toBe(true);
    expect(isSensitiveStep({ stage: "official-site", url: "https://broker.test/" })).toBe(false);
  });

  it("allows raw screenshots for sensitive pages in test-only mode", () => {
    const artifact = createArtifactPolicy({
      runId: "run-1",
      stepId: "step-1",
      kind: "screenshot",
      stage: "kyc",
      url: "https://broker.test/identity-verification",
      requestedUri: "/artifacts/raw.png",
      sensitiveArtifactPolicy: "allow-raw-test-only",
    });

    expect(artifact.privacy).toBe("sensitive-raw");
    expect(artifact.uri).toBe("/artifacts/raw.png");
    expect(artifact.retentionDays).toBe(30);
  });

  it("can still skip raw sensitive screenshots when policy is strict", () => {
    const artifact = createArtifactPolicy({
      runId: "run-1",
      stepId: "step-1",
      kind: "screenshot",
      stage: "poa",
      url: "https://broker.test/proof-of-address",
      requestedUri: "/artifacts/raw.png",
      sensitiveArtifactPolicy: "skip-raw",
    });

    expect(artifact.privacy).toBe("skipped-sensitive");
    expect(artifact.uri).toBeUndefined();
  });

  it("allows non-sensitive screenshots with retention", () => {
    const artifact = createArtifactPolicy({
      runId: "run-1",
      stepId: "step-1",
      kind: "screenshot",
      stage: "signup",
      url: "https://broker.test/signup",
      requestedUri: "/artifacts/signup.png",
    });

    expect(artifact.privacy).toBe("non-sensitive");
    expect(artifact.uri).toBe("/artifacts/signup.png");
    expect(artifact.retentionDays).toBe(30);
  });
});
