import { describe, expect, it } from "vitest";
import {
  chooseAcceptedBaseline,
  createVisualDiffDecision,
  latestAcceptedVisualDiffDecisionsByStage,
} from "@/lib/baseline-review";
import type { Artifact, ChangeRecord, VisualDiffDecision } from "@/lib/types";

const createdAt = "2026-05-16T10:00:00.000Z";

describe("baseline review", () => {
  it("creates an accepted baseline decision for one visual diff artifact", () => {
    const decision = createVisualDiffDecision({
      artifactId: "artifact-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      stage: "kyc",
      decision: "accepted",
      operator: "local-operator",
      notes: "New KYC layout accepted as baseline.",
      createdAt,
    });

    expect(decision).toMatchObject({
      artifactId: "artifact-1",
      brokerId: "plus500",
      stage: "kyc",
      decision: "accepted",
      operator: "local-operator",
    });
    expect(decision.auditTrail.at(-1)).toContain("accepted");
  });

  it("selects the latest accepted visual diff as the broker-stage baseline", () => {
    const artifacts = [
      { id: "older", runId: "run-1", stepId: "s1", kind: "visual-diff", privacy: "non-sensitive", createdAt: "2026-05-15T10:00:00.000Z", retentionDays: 30 },
      { id: "newer", runId: "run-2", stepId: "s2", kind: "visual-diff", privacy: "sensitive-raw", createdAt: "2026-05-16T10:00:00.000Z", retentionDays: 30 },
    ] satisfies Artifact[];

    const changes = [
      { id: "c1", brokerId: "plus500", brokerName: "Plus500", changedArea: "Screenshot diff: kyc", severity: "medium", analystDecision: "accepted", summary: "old", notes: "Visual diff artifact: older", createdAt: artifacts[0].createdAt },
      { id: "c2", brokerId: "plus500", brokerName: "Plus500", changedArea: "Screenshot diff: kyc", severity: "medium", analystDecision: "accepted", summary: "new", notes: "Visual diff artifact: newer", createdAt: artifacts[1].createdAt },
    ] satisfies ChangeRecord[];

    expect(chooseAcceptedBaseline({ brokerId: "plus500", stage: "kyc", artifacts, changes })?.id).toBe("newer");
  });

  it("keeps only the latest accepted visual diff decision per stage", () => {
    const decisions = [
      decision("old-kyc", "kyc", "accepted", "2026-05-15T10:00:00.000Z"),
      decision("new-kyc", "kyc", "accepted", "2026-05-16T10:00:00.000Z"),
      decision("ignored-poa", "poa", "ignored", "2026-05-16T11:00:00.000Z"),
      decision("accepted-poa", "poa", "accepted", "2026-05-16T09:00:00.000Z"),
    ];

    expect(latestAcceptedVisualDiffDecisionsByStage(decisions).map((item) => item.artifactId)).toEqual([
      "new-kyc",
      "accepted-poa",
    ]);
  });
});

function decision(
  artifactId: string,
  stage: VisualDiffDecision["stage"],
  decisionStatus: VisualDiffDecision["decision"],
  createdAt: string,
): VisualDiffDecision {
  return {
    id: `decision-${artifactId}`,
    artifactId,
    brokerId: "plus500",
    brokerName: "Plus500",
    stage,
    decision: decisionStatus,
    operator: "local-operator",
    notes: "",
    createdAt,
    auditTrail: [],
  };
}
