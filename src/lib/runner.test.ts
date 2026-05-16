import { describe, expect, it } from "vitest";
import { createBestBrokersSnapshot } from "@/lib/bestbrokers";
import { createMockRunnerEvents, materializeRunnerEvents } from "@/lib/runner";

describe("runner event materialization", () => {
  it("materializes normalized steps, artifacts, and human tasks", () => {
    const [target] = createBestBrokersSnapshot({ topN: 1 }).targets;
    const materialized = materializeRunnerEvents(target, createMockRunnerEvents(target));

    expect(materialized.run.brokerName).toBe("ActivTrades");
    expect(materialized.run.status).toBe("paused");
    expect(materialized.steps.map((step) => step.stage)).toContain("source-monitor");
    expect(materialized.steps.map((step) => step.stage)).toContain("kyc");
    expect(materialized.humanTasks[0]).toMatchObject({
      reason: "email",
      status: "open",
    });
  });

  it("does not persist a raw screenshot for the mock KYC step", () => {
    const [target] = createBestBrokersSnapshot({ topN: 1 }).targets;
    const materialized = materializeRunnerEvents(target, createMockRunnerEvents(target));
    const skipped = materialized.artifacts.find((artifact) => artifact.privacy === "skipped-sensitive");

    expect(skipped).toBeDefined();
    expect(skipped?.uri).toBeUndefined();
  });
});
