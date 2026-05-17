import { describe, expect, it } from "vitest";
import { createBusinessDiffs } from "@/lib/business-diff";
import type { Artifact, StepBusinessSnapshot } from "@/lib/types";

function snapshot(overrides: Partial<StepBusinessSnapshot>): StepBusinessSnapshot {
  return {
    id: "snapshot-1",
    runId: "run-current",
    stepId: "step-1",
    stage: "kyc",
    snapshotJson: {
      documentsRequested: ["passport"],
    },
    sensitivity: "redacted",
    comparableHash: "hash-1",
    createdAt: "2026-05-16T00:00:00.000Z",
    ...overrides,
  };
}

function artifact(overrides: Partial<Artifact>): Artifact {
  return {
    id: "artifact-step-1-screenshot",
    runId: "run-current",
    stepId: "step-1",
    kind: "screenshot",
    privacy: "non-sensitive",
    uri: "/tmp/artifacts/run-current/kyc.png",
    createdAt: "2026-05-16T00:00:00.000Z",
    retentionDays: 30,
    ...overrides,
  };
}

describe("business diff generation", () => {
  it("creates an initial profile when no baseline exists", () => {
    const diffs = createBusinessDiffs({
      brokerId: "fusion-markets",
      brokerName: "Fusion Markets",
      currentRunId: "run-current",
      baselineRunId: undefined,
      baselineSnapshots: [],
      currentSnapshots: [snapshot({})],
    });

    expect(diffs).toHaveLength(1);
    expect(diffs[0]).toMatchObject({
      category: "kyc",
      severity: "low",
      decision: "new",
      title: "Initial KYC profile captured",
    });
  });

  it("does not repeat profile in initial profile stage titles", () => {
    const diffs = createBusinessDiffs({
      brokerId: "fp-markets",
      brokerName: "FP Markets",
      currentRunId: "run-current",
      baselineRunId: undefined,
      baselineSnapshots: [],
      currentSnapshots: [
        snapshot({
          stage: "profile",
          snapshotJson: { requiredFields: ["first name", "last name"] },
        }),
      ],
    });

    expect(diffs[0]).toMatchObject({
      category: "profile",
      title: "Initial profile captured",
      summary: "Initial profile business requirements captured for baseline comparison.",
    });
  });

  it("classifies new KYC document requirements as high severity", () => {
    const diffs = createBusinessDiffs({
      brokerId: "fusion-markets",
      brokerName: "Fusion Markets",
      currentRunId: "run-current",
      baselineRunId: "run-baseline",
      baselineSnapshots: [
        snapshot({
          runId: "run-baseline",
          snapshotJson: { documentsRequested: ["passport"] },
          comparableHash: "baseline",
        }),
      ],
      currentSnapshots: [
        snapshot({
          snapshotJson: { documentsRequested: ["passport", "proof of address"] },
          comparableHash: "current",
        }),
      ],
    });

    expect(diffs[0]).toMatchObject({
      category: "kyc",
      severity: "high",
      decision: "needs-follow-up",
    });
    expect(diffs[0].summary).toContain("proof of address");
  });

  it("summarizes newly observed signup required fields by name", () => {
    const diffs = createBusinessDiffs({
      brokerId: "avatrade",
      brokerName: "AvaTrade",
      currentRunId: "run-current",
      baselineRunId: "run-baseline",
      baselineSnapshots: [
        snapshot({
          runId: "run-baseline",
          stage: "signup",
          snapshotJson: { requiredFields: ["email"] },
          comparableHash: "baseline",
        }),
      ],
      currentSnapshots: [
        snapshot({
          stage: "signup",
          snapshotJson: { requiredFields: ["email", "password"] },
          comparableHash: "current",
        }),
      ],
    });

    expect(diffs[0]).toMatchObject({
      category: "signup-fields",
      severity: "medium",
      decision: "new",
      summary: "New required fields detected: password.",
    });
  });

  it("links business diffs to current step page evidence artifacts", () => {
    const diffs = createBusinessDiffs({
      brokerId: "fp-markets",
      brokerName: "FP Markets",
      currentRunId: "run-current",
      baselineRunId: "run-baseline",
      baselineSnapshots: [
        snapshot({
          runId: "run-baseline",
          snapshotJson: { documentsRequested: ["passport"] },
          comparableHash: "baseline",
        }),
      ],
      currentSnapshots: [
        snapshot({
          snapshotJson: { documentsRequested: ["passport", "national id"] },
          comparableHash: "current",
        }),
      ],
      currentArtifacts: [
        artifact({ id: "artifact-step-1-screenshot", stepId: "step-1" }),
        artifact({ id: "artifact-step-1-html-snapshot", stepId: "step-1", kind: "html-snapshot" }),
        artifact({ id: "artifact-other-step-screenshot", stepId: "other-step" }),
      ],
    });

    expect(diffs[0].evidenceArtifactIds).toEqual([
      "artifact-step-1-screenshot",
      "artifact-step-1-html-snapshot",
    ]);
  });
});
