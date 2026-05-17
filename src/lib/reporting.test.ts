import { describe, expect, it } from "vitest";
import { createAutomationReport } from "@/lib/reporting";
import type {
  Artifact,
  BrokerMatrixRow,
  BusinessDiff,
  ChangeRecord,
  FlowStep,
  HumanTask,
  HumanTaskWithEvidence,
  ProfileQualitySummary,
  VisualDiffDecision,
} from "@/lib/types";

const generatedAt = "2026-05-16T10:00:00.000Z";

describe("automation reporting", () => {
  it("builds a business-facing operational report without selector details", () => {
    const profileQuality: ProfileQualitySummary = {
      total: 2,
      profileHit: 1,
      genericFallback: 1,
      manualReview: 0,
      defensivePause: 0,
      notRun: 0,
      maintenanceNeeded: 1,
    };

    const report = createAutomationReport({
      generatedAt,
      summary: {
        targetCount: 2,
        sourceStatus: "live",
        sourceCapturedAt: generatedAt,
        targets: 2,
        enabledTargets: 2,
        runs: 4,
        pausedRuns: 1,
        openHumanTasks: 1,
        changes: 2,
      },
      matrix: [
        {
          id: "plus500",
          name: "Plus500",
          enabled: true,
          openHumanTasks: 1,
          profileQuality: {
            status: "generic-fallback",
            scriptProfile: "plus500-cfd-onboarding-v1",
            needsMaintenance: true,
            summary: "Generic fallback reached signup but needs broker-specific maintenance.",
          },
          latestRun: {
            id: "run-1",
            status: "paused",
            summary: "Paused at email verification checkpoint.",
          },
        } as BrokerMatrixRow,
      ],
      profileQuality,
      businessDiffs: [
        {
          id: "diff-1",
          brokerId: "plus500",
          brokerName: "Plus500",
          currentRunId: "run-1",
          stage: "kyc",
          category: "kyc",
          severity: "high",
          title: "KYC document requirement changed",
          summary: "New proof of identity requirement detected.",
          afterJson: { documentsRequested: ["passport", "proof of address"] },
          evidenceArtifactIds: ["artifact-1"],
          decision: "new",
          createdAt: generatedAt,
        } satisfies BusinessDiff,
      ],
      changes: [
        {
          id: "change-1",
          brokerId: "plus500",
          brokerName: "Plus500",
          baselineRunId: "run-0",
          currentRunId: "run-1",
          changedArea: "Screenshot diff: kyc",
          severity: "medium",
          analystDecision: "new",
          summary: "Visual layout changed on KYC stage.",
          notes: "Visual diff artifact: visual-1; privacy=sensitive-raw",
          createdAt: generatedAt,
        } satisfies ChangeRecord,
      ],
      humanTasks: [
        {
          id: "task-1",
          runId: "run-1",
          brokerId: "plus500",
          brokerName: "Plus500",
          reason: "email",
          browserSessionRef: "session-1",
          instructions: "Complete email verification in the assisted session.",
          status: "open",
          createdAt: generatedAt,
          auditTrail: [],
        } satisfies HumanTask,
      ],
    });

    expect(report.coverage).toMatchObject({
      targets: 2,
      enabledTargets: 2,
      runs: 4,
      pausedRuns: 1,
      openHumanTasks: 1,
    });
    expect(report.profileQuality.maintenanceNeeded).toBe(1);
    expect(report.businessChanges.high).toBe(1);
    expect(report.screenshotDiffs).toMatchObject({ total: 1, sensitiveRaw: 1 });
    expect(report.blockers[0]).toMatchObject({
      brokerName: "Plus500",
      reason: "email",
      status: "open",
    });
    expect(report.highlights.some((highlight) => highlight.includes("Plus500"))).toBe(true);
    expect(report.markdown).toContain("# Broker Automation Operational Report");
    expect(report.markdown).not.toMatch(/\b(selector|xpath|css)\b/i);
  });

  it("counts sensitive raw screenshot diffs from visual diff artifacts", () => {
    const report = createAutomationReport({
      generatedAt,
      summary: {
        targetCount: 1,
        sourceStatus: "live",
        sourceCapturedAt: generatedAt,
        targets: 1,
        enabledTargets: 1,
        runs: 2,
        pausedRuns: 0,
        openHumanTasks: 0,
        changes: 1,
      },
      matrix: [],
      profileQuality: {
        total: 1,
        profileHit: 1,
        genericFallback: 0,
        manualReview: 0,
        defensivePause: 0,
        notRun: 0,
        maintenanceNeeded: 0,
      },
      businessDiffs: [],
      changes: [
        {
          id: "change-visual-1",
          brokerId: "plus500",
          brokerName: "Plus500",
          baselineRunId: "run-0",
          currentRunId: "run-1",
          changedArea: "Screenshot diff: poa",
          severity: "medium",
          analystDecision: "new",
          summary: "POA visual evidence changed.",
          notes: "Visual diff artifact: artifact-sensitive-1",
          createdAt: generatedAt,
        } satisfies ChangeRecord,
      ],
      visualDiffArtifacts: [
        {
          id: "artifact-sensitive-1",
          runId: "run-1",
          stepId: "step-poa",
          kind: "visual-diff",
          privacy: "sensitive-raw",
          uri: "artifacts/run-1/poa-diff.html",
          createdAt: generatedAt,
          retentionDays: 30,
        } satisfies Artifact,
      ],
      humanTasks: [],
    });

    expect(report.screenshotDiffs).toMatchObject({
      total: 1,
      sensitiveRaw: 1,
    });
    expect(report.markdown).toContain("Sensitive raw test artifacts: 1");
  });

  it("summarizes visual diff review decisions", () => {
    const report = createAutomationReport({
      generatedAt,
      summary: {
        targetCount: 1,
        sourceStatus: "live",
        sourceCapturedAt: generatedAt,
        targets: 1,
        enabledTargets: 1,
        runs: 2,
        pausedRuns: 0,
        openHumanTasks: 0,
        changes: 1,
      },
      matrix: [],
      profileQuality: {
        total: 1,
        profileHit: 1,
        genericFallback: 0,
        manualReview: 0,
        defensivePause: 0,
        notRun: 0,
        maintenanceNeeded: 0,
      },
      businessDiffs: [],
      changes: [],
      visualDiffArtifacts: [],
      visualDiffDecisions: [
        { id: "d1", artifactId: "a1", brokerId: "plus500", brokerName: "Plus500", stage: "kyc", decision: "accepted", operator: "local", notes: "", createdAt: generatedAt, auditTrail: [] },
        { id: "d2", artifactId: "a2", brokerId: "plus500", brokerName: "Plus500", stage: "poa", decision: "needs-follow-up", operator: "local", notes: "", createdAt: generatedAt, auditTrail: [] },
      ] satisfies VisualDiffDecision[],
      humanTasks: [],
    });

    expect(report.visualReview).toEqual({
      accepted: 1,
      ignored: 0,
      needsFollowUp: 1,
      new: 0,
    });
    expect(report.markdown).toContain("Accepted baselines: 1");
  });

  it("summarizes inbox evidence coverage for email blockers", () => {
    const report = createAutomationReport({
      generatedAt,
      summary: {
        targetCount: 1,
        sourceStatus: "live",
        sourceCapturedAt: generatedAt,
        targets: 1,
        enabledTargets: 1,
        runs: 1,
        pausedRuns: 1,
        openHumanTasks: 2,
        changes: 0,
      },
      matrix: [],
      profileQuality: {
        total: 1,
        profileHit: 0,
        genericFallback: 0,
        manualReview: 0,
        defensivePause: 1,
        notRun: 0,
        maintenanceNeeded: 0,
      },
      businessDiffs: [],
      changes: [],
      humanTasks: [
        humanTaskWithEvidence("task-email-with-evidence", "email", 1),
        humanTaskWithEvidence("task-email-without-evidence", "email", 0),
        humanTaskWithEvidence("task-captcha", "captcha", 0),
      ],
    });

    expect(report.inboxEvidence).toEqual({
      total: 1,
      emailBlockers: 2,
      emailBlockersWithEvidence: 1,
      emailBlockersMissingEvidence: 1,
    });
    expect(report.blockers).toEqual([
      expect.objectContaining({
        reason: "email",
        inboxEvidenceCount: 1,
        inboxEvidenceStatus: "available",
      }),
      expect.objectContaining({
        reason: "email",
        inboxEvidenceCount: 0,
        inboxEvidenceStatus: "missing",
      }),
      expect.objectContaining({
        reason: "captcha",
        inboxEvidenceCount: 0,
        inboxEvidenceStatus: "not-applicable",
      }),
    ]);
    expect(report.markdown).toContain("Email blockers with inbox evidence: 1/2");
    expect(report.markdown).toContain("Plus500: email (open, inbox evidence available)");
    expect(report.markdown).toContain("Plus500: email (open, inbox evidence missing)");
  });

  it("summarizes assisted signup preflight outcomes", () => {
    const report = createAutomationReport({
      generatedAt,
      summary: {
        targetCount: 2,
        sourceStatus: "live",
        sourceCapturedAt: generatedAt,
        targets: 2,
        enabledTargets: 2,
        runs: 2,
        pausedRuns: 2,
        openHumanTasks: 2,
        changes: 0,
      },
      matrix: [],
      profileQuality: {
        total: 2,
        profileHit: 2,
        genericFallback: 0,
        manualReview: 0,
        defensivePause: 0,
        notRun: 0,
        maintenanceNeeded: 0,
      },
      businessDiffs: [],
      changes: [],
      flowSteps: [
        flowStep("step-1", ["signup-preflight", "signup-preflight:reached"]),
        flowStep("step-2", ["signup-preflight", "signup-preflight:blocked", "defensive:slider"]),
        flowStep("step-3", ["signup-preflight", "signup-preflight:navigation-failed", "navigation-error"]),
        flowStep("step-4", ["signup-preflight", "signup-preflight:reached", "signup-entry:same-page-handoff"]),
      ],
      humanTasks: [],
    });

    expect(report.signupPreflight).toEqual({
      total: 4,
      reached: 2,
      blocked: 1,
      navigationFailed: 1,
      manualReview: 3,
      samePageHandoff: 1,
      defensiveCheckpoints: {
        slider: 1,
      },
    });
    expect(report.markdown).toContain("## Signup Preflight");
    expect(report.markdown).toContain("Blocked: 1");
    expect(report.markdown).toContain("Same-page handoff: 1");
    expect(report.highlights.join(" ")).toContain("same-page signup handoff");
  });
});

function flowStep(id: string, detectedLabels: string[]): FlowStep {
  return {
    id,
    runId: `run-${id}`,
    stage: "signup",
    url: "https://broker.test/signup",
    status: "paused",
    startedAt: generatedAt,
    detectedLabels,
    notes: "",
    sensitive: false,
  };
}

function humanTaskWithEvidence(
  id: string,
  reason: HumanTask["reason"],
  evidenceCount: number,
): HumanTaskWithEvidence {
  return {
    id,
    runId: "run-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    reason,
    browserSessionRef: "session-1",
    instructions: "Complete checkpoint.",
    status: "open",
    createdAt: generatedAt,
    auditTrail: [],
    inboxEvidence: Array.from({ length: evidenceCount }, (_, index) => ({
      id: `evidence-${index}`,
      humanTaskId: id,
      runId: "run-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      subject: "Verify",
      links: [],
      redactedTextPreview: "Code [code-redacted]",
      operator: "local-operator",
      createdAt: generatedAt,
      auditTrail: [],
    })),
    assistedObservations: [],
  };
}
