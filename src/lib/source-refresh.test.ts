import { describe, expect, it } from "vitest";
import { createBestBrokersSnapshot } from "@/lib/bestbrokers";
import { createSourceChangeBatchInput } from "@/lib/source-refresh";
import type { ChangeRecord } from "@/lib/types";

describe("source refresh batch input", () => {
  it("creates a source-change batch for changed runnable targets in source order", () => {
    const snapshot = createBestBrokersSnapshot({
      capturedAt: "2026-05-17T08:00:00.000Z",
      targetLimit: 3,
      sourceStatus: "live",
    });

    const input = createSourceChangeBatchInput({
      snapshot,
      changes: [
        sourceChange(snapshot.targets[1].id, "BestBrokers CFD regulators changed"),
        sourceChange(snapshot.targets[0].id, "BestBrokers CFD rank changed"),
      ],
      mode: "live-probe",
      now: new Date("2026-05-17T09:00:00.000Z"),
    });

    expect(input).toEqual({
      name: "BestBrokers source-change batch 2026-05-17T09:00:00.000Z",
      brokerIds: [snapshot.targets[0].id, snapshot.targets[1].id],
      mode: "live-probe",
      createdBy: "source-monitor",
      triggerType: "source-change",
    });
  });

  it("skips removed targets because there is no current official-site target to run", () => {
    const snapshot = createBestBrokersSnapshot({
      capturedAt: "2026-05-17T08:00:00.000Z",
      targetLimit: 2,
      sourceStatus: "live",
    });

    expect(createSourceChangeBatchInput({
      snapshot,
      changes: [
        sourceChange("removed-broker", "BestBrokers CFD target removed"),
      ],
    })).toBeUndefined();
  });
});

function sourceChange(brokerId: string, changedArea: string): ChangeRecord {
  return {
    id: `change-${brokerId}`,
    brokerId,
    brokerName: brokerId,
    changedArea,
    severity: "high",
    analystDecision: "new",
    summary: changedArea,
    createdAt: "2026-05-17T08:00:00.000Z",
  };
}
