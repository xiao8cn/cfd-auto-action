import { describe, expect, it } from "vitest";
import { createBestBrokersSnapshot } from "@/lib/bestbrokers";
import { createMockRunnerEvents, materializeRunnerEvents } from "@/lib/runner";

describe("runner event materialization", () => {
  it("materializes normalized steps, artifacts, and human tasks", () => {
    const [target] = createBestBrokersSnapshot({ targetLimit: 1 }).targets;
    const materialized = materializeRunnerEvents(target, createMockRunnerEvents(target));

    expect(materialized.run.brokerName).toBe("Fusion Markets");
    expect(materialized.run.status).toBe("paused");
    expect(materialized.steps.map((step) => step.stage)).toContain("source-monitor");
    expect(materialized.steps.map((step) => step.stage)).toContain("kyc");
    expect(materialized.humanTasks[0]).toMatchObject({
      reason: "email",
      status: "open",
    });
  });

  it("persists raw KYC screenshots for controlled test-only comparison", () => {
    const [target] = createBestBrokersSnapshot({ targetLimit: 1 }).targets;
    const materialized = materializeRunnerEvents(target, createMockRunnerEvents(target));
    const sensitiveRaw = materialized.artifacts.find((artifact) => artifact.privacy === "sensitive-raw");

    expect(sensitiveRaw).toBeDefined();
    expect(sensitiveRaw?.uri).toContain("/kyc.png");
  });

  it("links every artifact to a materialized step", () => {
    const [target] = createBestBrokersSnapshot({ targetLimit: 1 }).targets;
    const materialized = materializeRunnerEvents(target, createMockRunnerEvents(target));
    const stepIds = new Set(materialized.steps.map((step) => step.id));

    expect(materialized.artifacts.every((artifact) => stepIds.has(artifact.stepId))).toBe(true);
  });
});
