import { describe, expect, it } from "vitest";
import { buildTarget, createBestBrokersSnapshot } from "@/lib/bestbrokers";
import { createSourceChangeRecords } from "@/lib/source-change";

describe("BestBrokers source change detection", () => {
  it("records added CFD broker targets", () => {
    const previous = createBestBrokersSnapshot({ targetLimit: 1, capturedAt: "2026-05-15T00:00:00.000Z" });
    const current = createBestBrokersSnapshot({ targetLimit: 2, capturedAt: "2026-05-16T00:00:00.000Z" });

    const changes = createSourceChangeRecords(previous.targets, current);

    expect(changes).toContainEqual(expect.objectContaining({
      brokerId: current.targets[1].id,
      changedArea: "BestBrokers CFD target added",
      severity: "medium",
      analystDecision: "new",
    }));
  });

  it("marks removed targets as high severity because coverage changes", () => {
    const previous = createBestBrokersSnapshot({ targetLimit: 2, capturedAt: "2026-05-15T00:00:00.000Z" });
    const current = createBestBrokersSnapshot({ targetLimit: 1, capturedAt: "2026-05-16T00:00:00.000Z" });

    const changes = createSourceChangeRecords(previous.targets, current);

    expect(changes).toContainEqual(expect.objectContaining({
      brokerId: previous.targets[1].id,
      changedArea: "BestBrokers CFD target removed",
      severity: "high",
    }));
  });

  it("records regulator changes as high severity", () => {
    const previous = createBestBrokersSnapshot({ targetLimit: 1, capturedAt: "2026-05-15T00:00:00.000Z" });
    const changedTarget = buildTarget(previous.targets[0].name, 1, "2026-05-16T00:00:00.000Z", {
      regulators: ["New Regulator"],
    });
    const current = {
      ...createBestBrokersSnapshot({ targetLimit: 1, capturedAt: "2026-05-16T00:00:00.000Z" }),
      targets: [changedTarget],
    };

    const changes = createSourceChangeRecords(previous.targets, current);

    expect(changes).toContainEqual(expect.objectContaining({
      brokerId: previous.targets[0].id,
      changedArea: "BestBrokers CFD regulators changed",
      severity: "high",
    }));
  });
});
