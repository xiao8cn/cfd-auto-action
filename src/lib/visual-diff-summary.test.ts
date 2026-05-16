import { describe, expect, it } from "vitest";
import { createVisualDiffSummaries } from "@/lib/visual-diff-summary";
import type { Artifact, ChangeRecord, VisualDiffDecision } from "@/lib/types";

const visualDiff: Artifact = {
  id: "artifact-run-2-step-2-visual-diff",
  runId: "run-2",
  stepId: "run-2-step-2",
  kind: "visual-diff",
  privacy: "sensitive-raw",
  uri: "/tmp/diff.html",
  createdAt: "2026-05-16T00:00:00.000Z",
  retentionDays: 90,
};

const screenshot: Artifact = {
  ...visualDiff,
  id: "artifact-run-2-step-2-screenshot",
  kind: "screenshot",
};

const change: ChangeRecord = {
  id: "change-run-2-kyc-screenshot-diff",
  brokerId: "plus500",
  brokerName: "Plus500",
  baselineRunId: "run-1",
  currentRunId: "run-2",
  changedArea: "Screenshot diff: kyc",
  severity: "medium",
  analystDecision: "new",
  summary: "KYC changed.",
  notes: "Visual diff artifact: artifact-run-2-step-2-visual-diff",
  createdAt: "2026-05-16T00:00:00.000Z",
};

describe("visual diff summary", () => {
  it("keeps only visual diff artifacts and links matching change records", () => {
    expect(createVisualDiffSummaries([visualDiff, screenshot], [change])).toEqual([
      {
        artifact: visualDiff,
        change,
        stage: "kyc",
        baselineRunId: "run-1",
        currentRunId: "run-2",
      },
    ]);
  });

  it("still exposes unlinked visual diff artifacts", () => {
    expect(createVisualDiffSummaries([visualDiff], [])).toEqual([
      {
        artifact: visualDiff,
        change: undefined,
        stage: "unknown",
        baselineRunId: undefined,
        currentRunId: "run-2",
      },
    ]);
  });

  it("attaches the latest review decision for each visual diff artifact", () => {
    const olderDecision = decision("older", "ignored", "2026-05-16T01:00:00.000Z");
    const newerDecision = decision("newer", "accepted", "2026-05-16T02:00:00.000Z");

    expect(createVisualDiffSummaries([visualDiff], [change], [olderDecision, newerDecision])).toEqual([
      expect.objectContaining({
        artifact: visualDiff,
        reviewDecision: newerDecision,
      }),
    ]);
  });
});

function decision(
  id: string,
  status: VisualDiffDecision["decision"],
  createdAt: string,
): VisualDiffDecision {
  return {
    id,
    artifactId: visualDiff.id,
    brokerId: "plus500",
    brokerName: "Plus500",
    stage: "kyc",
    decision: status,
    operator: "local-operator",
    notes: "",
    createdAt,
    auditTrail: [],
  };
}
