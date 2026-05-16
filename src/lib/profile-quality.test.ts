import { describe, expect, it } from "vitest";
import { createProfileQuality, summarizeProfileQuality } from "@/lib/profile-quality";
import type { AutomationRun, BrokerTarget, FlowStep, HumanTask } from "@/lib/types";

const target: BrokerTarget = {
  id: "plus500",
  name: "Plus500",
  canonicalUrl: "https://www.plus500.com/",
  bestBrokersReviewUrl: "https://www.bestbrokers.com/reviews/plus500/",
  bestBrokersRank: 1,
  jurisdictions: ["FCA"],
  enabled: true,
  scriptProfile: "plus500-cfd-onboarding-v1",
  auditStatus: "pending",
  auditNotes: "",
  sourceAttributes: {},
  riskNotes: "",
  source: "bestbrokers",
  sourceCapturedAt: "2026-05-16T00:00:00.000Z",
};

const run: AutomationRun = {
  id: "run-1",
  brokerId: "plus500",
  brokerName: "Plus500",
  startedAt: "2026-05-16T00:00:00.000Z",
  status: "completed",
  environment: "local-dev",
  summary: "Probe complete",
};

function step(labels: string[]): FlowStep {
  return {
    id: "step-1",
    runId: "run-1",
    stage: "official-site",
    url: "https://www.plus500.com/",
    status: "passed",
    startedAt: "2026-05-16T00:00:00.000Z",
    detectedLabels: labels,
    notes: "",
    sensitive: false,
  };
}

function task(reason: HumanTask["reason"]): HumanTask {
  return {
    id: "task-1",
    runId: "run-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    reason,
    browserSessionRef: "session-1",
    instructions: "",
    status: "open",
    createdAt: "2026-05-16T00:00:00.000Z",
    auditTrail: [],
  };
}

describe("profile quality", () => {
  it("classifies broker-specific profile hits with matched hints", () => {
    expect(
      createProfileQuality({
        target,
        latestRun: run,
        latestRunSteps: [step(["script-profile:plus500-cfd-onboarding-v1", "signup-match:profile", "signup-hint:plus500-start-trading"])],
        openHumanTasks: [],
      }),
    ).toMatchObject({
      status: "profile-hit",
      matchedHint: "plus500-start-trading",
      needsMaintenance: false,
    });
  });

  it("classifies generic fallback as a maintenance need", () => {
    expect(
      createProfileQuality({
        target,
        latestRun: run,
        latestRunSteps: [step(["signup-entry-detected", "signup-match:generic", "signup-hint:generic-open-account"])],
        openHumanTasks: [],
      }),
    ).toMatchObject({
      status: "generic-fallback",
      matchedHint: "generic-open-account",
      needsMaintenance: true,
    });
  });

  it("classifies missing signup entry as manual review", () => {
    const pausedRun = { ...run, status: "paused" as const };

    expect(
      createProfileQuality({
        target,
        latestRun: pausedRun,
        latestRunSteps: [step(["signup-entry-missing"])],
        openHumanTasks: [task("manual-review")],
      }),
    ).toMatchObject({
      status: "manual-review",
      needsMaintenance: true,
    });
  });

  it("summarizes quality buckets for dashboard counters", () => {
    const summary = summarizeProfileQuality([
      { status: "profile-hit", needsMaintenance: false },
      { status: "profile-hit", needsMaintenance: false },
      { status: "generic-fallback", needsMaintenance: true },
      { status: "manual-review", needsMaintenance: true },
    ]);

    expect(summary).toEqual({
      total: 4,
      profileHit: 2,
      genericFallback: 1,
      manualReview: 1,
      defensivePause: 0,
      notRun: 0,
      maintenanceNeeded: 2,
    });
  });
});
