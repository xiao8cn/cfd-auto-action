import { describe, expect, it, vi } from "vitest";

const source = {
  id: "bestbrokers-live",
  capturedAt: "2026-05-17T08:00:00.000Z",
  sourceUrl: "https://www.bestbrokers.com/cfd-brokers/",
  targetScope: "cfd-brokers",
  targetCount: 1,
  brokerCount: 1,
  sourceStatus: "live",
  notes: "live source",
  targets: [],
};

vi.mock("@/lib/store", () => ({
  getSourceSnapshot: vi.fn(async () => source),
  getOperationalSummary: vi.fn(async () => ({
    targetCount: 1,
    sourceStatus: "live",
    sourceCapturedAt: "2026-05-17T08:00:00.000Z",
    targets: 1,
    enabledTargets: 1,
    runs: 0,
    pausedRuns: 0,
    openHumanTasks: 0,
    changes: 1,
  })),
  getBrokerMatrix: vi.fn(async () => []),
  refreshBestBrokersSource: vi.fn(async () => ({
    snapshot: source,
    changes: [
      {
        id: "change-plus500-regulators",
        brokerId: "plus500",
        brokerName: "Plus500",
        changedArea: "BestBrokers CFD regulators changed",
        severity: "high",
        analystDecision: "new",
        summary: "Plus500 regulators changed.",
        createdAt: "2026-05-17T08:00:00.000Z",
      },
    ],
    batch: {
      id: "batch-source-change",
      name: "BestBrokers source-change batch",
      triggerType: "source-change",
      status: "queued",
      requestedBrokerIds: ["plus500"],
      createdAt: "2026-05-17T08:00:00.000Z",
      createdBy: "source-monitor",
      summary: "Queued 1 broker target.",
      mode: "live-probe",
    },
    queueItems: [],
  })),
}));

describe("brokers API", () => {
  it("refreshes BestBrokers source and can create source-change batches", async () => {
    const store = await import("@/lib/store");
    const { POST } = await import("./route");

    const response = await POST(new Request("http://127.0.0.1/api/brokers", {
      method: "POST",
      body: JSON.stringify({
        refresh: true,
        createBatchOnChanges: true,
        mode: "live-probe",
        createdBy: "source-monitor",
      }),
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(store.refreshBestBrokersSource).toHaveBeenCalledWith({
      targetLimit: undefined,
      createBatchOnChanges: true,
      mode: "live-probe",
      createdBy: "source-monitor",
    });
    expect(body.refresh.changes).toHaveLength(1);
    expect(body.refresh.batch.triggerType).toBe("source-change");
    expect(body.summary.changes).toBe(1);
  });
});
