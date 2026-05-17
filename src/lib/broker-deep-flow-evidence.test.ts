import { describe, expect, it } from "vitest";
import { summarizeObservedDeepFlowEvidence } from "@/lib/broker-deep-flow-evidence";
import type { FlowStep } from "@/lib/types";

describe("broker deep flow evidence", () => {
  it("keeps the latest observed evidence per deep-flow stage", () => {
    const evidence = summarizeObservedDeepFlowEvidence(
      "plus500",
      [
        step("old-profile", "profile", "2026-05-17T09:00:00.000Z", ["broker-stage:plus500:profile"]),
        step("new-profile", "profile", "2026-05-17T10:00:00.000Z", ["deep-flow-stage:profile", "required-field:first name"]),
        step("kyc", "kyc", "2026-05-17T10:05:00.000Z", ["broker-stage:plus500:kyc", "document-requested:passport"]),
        step("mock-poa", "poa", "2026-05-17T10:06:00.000Z", ["proof-of-address"]),
      ],
      [
        { id: "artifact-new-profile-screenshot", stepId: "new-profile", uri: "/tmp/profile.png" },
        { id: "artifact-new-profile-html", stepId: "new-profile", uri: "/tmp/profile.html" },
        { id: "artifact-kyc-skipped", stepId: "kyc" },
        { id: "artifact-unrelated", stepId: "other", uri: "/tmp/other.png" },
      ],
    );

    expect(evidence).toEqual([
      {
        stage: "profile",
        stepId: "new-profile",
        runId: "run-new-profile",
        url: "https://broker.test/profile",
        status: "passed",
        observedAt: "2026-05-17T10:00:00.000Z",
        sensitive: false,
        evidenceArtifactIds: ["artifact-new-profile-screenshot", "artifact-new-profile-html"],
        labels: ["deep-flow-stage:profile", "required-field:first name"],
      },
      {
        stage: "kyc",
        stepId: "kyc",
        runId: "run-kyc",
        url: "https://broker.test/kyc",
        status: "passed",
        observedAt: "2026-05-17T10:05:00.000Z",
        sensitive: true,
        evidenceArtifactIds: [],
        labels: ["broker-stage:plus500:kyc", "document-requested:passport"],
      },
    ]);
  });
});

function step(
  id: string,
  stage: FlowStep["stage"],
  startedAt: string,
  detectedLabels: string[],
): FlowStep {
  return {
    id,
    runId: `run-${id}`,
    stage,
    url: `https://broker.test/${stage}`,
    status: "passed",
    startedAt,
    endedAt: startedAt,
    detectedLabels,
    notes: "Observed.",
    sensitive: stage === "kyc" || stage === "poa",
  };
}
