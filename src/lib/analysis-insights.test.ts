import { describe, expect, it } from "vitest";
import { createAnalysisInsights } from "@/lib/analysis-insights";
import type { BrokerMatrixRow, BusinessDiff, HumanTask } from "@/lib/types";

const createdAt = "2026-05-17T00:00:00.000Z";

describe("analysis insights", () => {
  it("prioritizes high business changes and broker blockers without exposing selector details", () => {
    const insights = createAnalysisInsights({
      generatedAt: createdAt,
      matrix: [
        broker("plus500", "Plus500", true),
        broker("fusion-markets", "Fusion Markets", false),
      ],
      businessDiffs: [
        businessDiff("diff-1", "plus500", "Plus500", "kyc", "high", "new"),
        businessDiff("diff-2", "fusion-markets", "Fusion Markets", "poa", "medium", "accepted"),
      ],
      humanTasks: [
        humanTask("task-1", "plus500", "Plus500", "email"),
      ],
    });

    expect(insights.priorityQueue[0]).toMatchObject({
      severity: "high",
      brokerName: "Plus500",
      stage: "kyc",
    });
    expect(insights.brokerRisks[0]).toMatchObject({
      brokerId: "plus500",
      score: 9,
      openBusinessDiffs: 1,
      openHumanTasks: 1,
      profileNeedsMaintenance: true,
    });
    expect(insights.stageRisks).toEqual([
      expect.objectContaining({ stage: "kyc", high: 1, open: 1 }),
      expect.objectContaining({ stage: "poa", medium: 1, open: 0 }),
    ]);
    expect(JSON.stringify(insights)).not.toMatch(/\b(selector|xpath|css)\b/i);
  });
});

function broker(id: string, name: string, needsMaintenance: boolean): BrokerMatrixRow {
  return {
    id,
    name,
    canonicalUrl: `https://${id}.test`,
    bestBrokersReviewUrl: `https://www.bestbrokers.com/${id}/`,
    bestBrokersRank: 1,
    jurisdictions: ["FCA"],
    enabled: true,
    scriptProfile: id,
    auditStatus: "confirmed",
    auditNotes: "",
    sourceAttributes: {},
    riskNotes: "",
    source: "bestbrokers",
    sourceCapturedAt: createdAt,
    latestRun: {
      id: `run-${id}`,
      brokerId: id,
      brokerName: name,
      startedAt: createdAt,
      status: "paused",
      environment: "local-dev",
      summary: "Paused.",
    },
    stageStatuses: {
      "source-monitor": "passed",
      "official-site": "passed",
      signup: "paused",
      "email-verification": "not-run",
      profile: "not-run",
      suitability: "not-run",
      kyc: "not-run",
      poa: "not-run",
      "deposit-gate": "not-run",
    },
    openHumanTasks: 0,
    changeCount: 0,
    profileQuality: {
      status: needsMaintenance ? "manual-review" : "profile-hit",
      scriptProfile: id,
      needsMaintenance,
      summary: needsMaintenance ? "Needs review." : "Profile matched.",
    },
    deepFlowCoverage: {
      supportedStages: ["profile", "suitability", "kyc", "poa", "deposit-gate"],
      missingStages: [],
      stageCount: 5,
      brokerSpecificHintCount: 5,
      observedStages: [],
      unobservedStages: ["profile", "suitability", "kyc", "poa", "deposit-gate"],
      observedStageCount: 0,
      summary: "5/5 stages scripted with 5 broker-specific hints",
      observedSummary: "0/5 stages observed from runs",
    },
  };
}

function businessDiff(
  id: string,
  brokerId: string,
  brokerName: string,
  stage: BusinessDiff["stage"],
  severity: BusinessDiff["severity"],
  decision: BusinessDiff["decision"],
): BusinessDiff {
  return {
    id,
    brokerId,
    brokerName,
    currentRunId: `run-${brokerId}`,
    stage,
    category: "kyc",
    severity,
    title: `${brokerName} ${stage} changed`,
    summary: "Business requirement changed.",
    afterJson: {},
    evidenceArtifactIds: [],
    decision,
    createdAt,
  };
}

function humanTask(id: string, brokerId: string, brokerName: string, reason: HumanTask["reason"]): HumanTask {
  return {
    id,
    runId: `run-${brokerId}`,
    brokerId,
    brokerName,
    reason,
    status: "open",
    browserSessionRef: "session",
    instructions: "Operator action required.",
    createdAt,
    auditTrail: [],
  };
}
