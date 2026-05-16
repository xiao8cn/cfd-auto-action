import { describe, expect, it } from "vitest";
import { createArtifactPolicy, isSensitiveStep } from "@/lib/privacy";

describe("artifact privacy policy", () => {
  it("detects KYC and POA pages as sensitive", () => {
    expect(isSensitiveStep({ stage: "kyc", url: "https://broker.test/identity-verification" })).toBe(true);
    expect(isSensitiveStep({ stage: "official-site", url: "https://broker.test/proof-of-address" })).toBe(true);
    expect(isSensitiveStep({ stage: "official-site", url: "https://broker.test/" })).toBe(false);
  });

  it("skips raw screenshots for sensitive pages", () => {
    const artifact = createArtifactPolicy({
      runId: "run-1",
      stepId: "step-1",
      kind: "screenshot",
      stage: "kyc",
      url: "https://broker.test/identity-verification",
      requestedUri: "/artifacts/raw.png",
    });

    expect(artifact.privacy).toBe("skipped-sensitive");
    expect(artifact.uri).toBeUndefined();
    expect(artifact.retentionDays).toBe(0);
    expect(artifact.skippedReason).toContain("Raw screenshot was not persisted");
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
