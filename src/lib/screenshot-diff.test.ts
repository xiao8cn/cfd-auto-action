import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createScreenshotDiffPlan, selectScreenshotBaselineRun } from "@/lib/screenshot-diff";
import type { Artifact, AutomationRun, FlowStep } from "@/lib/types";

const startedAt = "2026-05-16T00:00:00.000Z";

function run(id: string): AutomationRun {
  return {
    id,
    brokerId: "plus500",
    brokerName: "Plus500",
    startedAt,
    status: "completed",
    environment: "local-dev",
    summary: "completed",
  };
}

function runWithStatus(id: string, status: AutomationRun["status"], startedAtOverride: string): AutomationRun {
  return {
    ...run(id),
    status,
    startedAt: startedAtOverride,
  };
}

function step(runId: string, id: string, sensitive = false): FlowStep {
  return {
    id,
    runId,
    stage: sensitive ? "kyc" : "official-site",
    url: sensitive ? "https://broker.test/kyc" : "https://broker.test/",
    status: "passed",
    startedAt,
    endedAt: startedAt,
    detectedLabels: sensitive ? ["identity-verification"] : ["landing-page"],
    notes: "",
    sensitive,
  };
}

function artifact(runId: string, stepId: string, uri: string, privacy: Artifact["privacy"] = "non-sensitive"): Artifact {
  return {
    id: `artifact-${stepId}-screenshot`,
    runId,
    stepId,
    kind: "screenshot",
    privacy,
    uri,
    createdAt: startedAt,
    retentionDays: 30,
  };
}

describe("screenshot diff", () => {
  it("selects the latest completed run as screenshot baseline", () => {
    const baseline = selectScreenshotBaselineRun({
      currentRunId: "run-current",
      candidateRuns: [
        runWithStatus("run-paused", "paused", "2026-05-16T03:00:00.000Z"),
        runWithStatus("run-completed-older", "completed", "2026-05-16T01:00:00.000Z"),
        runWithStatus("run-completed-newer", "completed", "2026-05-16T02:00:00.000Z"),
      ],
    });

    expect(baseline?.id).toBe("run-completed-newer");
  });

  it("does not create a diff without a baseline run", async () => {
    const plan = await createScreenshotDiffPlan({
      currentRun: run("run-current"),
      currentSteps: [step("run-current", "step-current")],
      currentArtifacts: [],
      artifactRoot: "/tmp/otacation-empty-diff",
    });

    expect(plan).toEqual({ artifacts: [], changes: [] });
  });

  it("includes sensitive KYC and POA screenshots when test-only raw capture is allowed", async () => {
    const root = await fs.mkdtemp(path.join("/tmp/", "otacation-sensitive-diff-"));
    const baselinePath = path.join(root, "baseline.png");
    const currentPath = path.join(root, "current.png");
    await fs.writeFile(baselinePath, "baseline-sensitive");
    await fs.writeFile(currentPath, "current-sensitive");

    const plan = await createScreenshotDiffPlan({
      baselineRun: run("run-baseline"),
      currentRun: run("run-current"),
      baselineSteps: [step("run-baseline", "step-baseline", true)],
      currentSteps: [step("run-current", "step-current", true)],
      baselineArtifacts: [artifact("run-baseline", "step-baseline", baselinePath)],
      currentArtifacts: [artifact("run-current", "step-current", currentPath)],
      artifactRoot: root,
    });

    expect(plan.artifacts).toHaveLength(1);
    expect(plan.artifacts[0]).toMatchObject({
      kind: "visual-diff",
      privacy: "sensitive-raw",
    });
    expect(plan.changes[0]).toMatchObject({
      changedArea: "Screenshot diff: kyc",
      severity: "medium",
    });
  });

  it("creates a visual diff artifact and change record for changed non-sensitive screenshots", async () => {
    const root = await fs.mkdtemp(path.join("/tmp/", "otacation-visual-diff-"));
    const baselinePath = path.join(root, "baseline.png");
    const currentPath = path.join(root, "current.png");
    await fs.writeFile(baselinePath, "baseline-image");
    await fs.writeFile(currentPath, "current-image");

    const plan = await createScreenshotDiffPlan({
      baselineRun: run("run-baseline"),
      currentRun: run("run-current"),
      baselineSteps: [step("run-baseline", "step-baseline")],
      currentSteps: [step("run-current", "step-current")],
      baselineArtifacts: [artifact("run-baseline", "step-baseline", baselinePath)],
      currentArtifacts: [artifact("run-current", "step-current", currentPath)],
      artifactRoot: root,
      createdAt: startedAt,
    });

    expect(plan.artifacts).toHaveLength(1);
    expect(plan.artifacts[0]).toMatchObject({
      id: "artifact-step-current-visual-diff",
      runId: "run-current",
      stepId: "step-current",
      kind: "visual-diff",
      privacy: "non-sensitive",
    });
    expect(await fs.readFile(plan.artifacts[0].uri!, "utf8")).toContain("Screenshot Diff");
    expect(plan.changes).toEqual([
      expect.objectContaining({
        brokerId: "plus500",
        brokerName: "Plus500",
        baselineRunId: "run-baseline",
        currentRunId: "run-current",
        changedArea: "Screenshot diff: official-site",
        severity: "low",
        analystDecision: "new",
      }),
    ]);
  });

  it("prefers an accepted stage baseline over the latest completed run baseline", async () => {
    const root = await fs.mkdtemp(path.join("/tmp/", "otacation-stage-baseline-"));
    const latestBaselinePath = path.join(root, "latest-baseline.png");
    const acceptedBaselinePath = path.join(root, "accepted-baseline.png");
    const currentPath = path.join(root, "current.png");
    await fs.writeFile(latestBaselinePath, "current-image");
    await fs.writeFile(acceptedBaselinePath, "accepted-baseline-image");
    await fs.writeFile(currentPath, "current-image");

    const latestBaselineRun = run("run-latest-baseline");
    const acceptedBaselineRun = run("run-accepted-baseline");
    const latestBaselineStep = step("run-latest-baseline", "step-latest-baseline");
    const acceptedBaselineStep = step("run-accepted-baseline", "step-accepted-baseline");
    const currentStep = step("run-current", "step-current");

    const plan = await createScreenshotDiffPlan({
      baselineRun: latestBaselineRun,
      currentRun: run("run-current"),
      baselineSteps: [latestBaselineStep],
      currentSteps: [currentStep],
      baselineArtifacts: [artifact("run-latest-baseline", "step-latest-baseline", latestBaselinePath)],
      currentArtifacts: [artifact("run-current", "step-current", currentPath)],
      baselineOverridesByStage: {
        "official-site": {
          run: acceptedBaselineRun,
          step: acceptedBaselineStep,
          artifact: artifact("run-accepted-baseline", "step-accepted-baseline", acceptedBaselinePath),
        },
      },
      artifactRoot: root,
      createdAt: startedAt,
    });

    expect(plan.changes).toEqual([
      expect.objectContaining({
        baselineRunId: "run-accepted-baseline",
        changedArea: "Screenshot diff: official-site",
      }),
    ]);
  });
});
