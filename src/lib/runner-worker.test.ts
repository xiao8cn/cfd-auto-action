import { describe, expect, it } from "vitest";
import { selectDueQueueItems, summarizeRunnerWorkerRun } from "@/lib/runner-worker";
import type { RunQueueItem } from "@/lib/types";

const now = new Date("2026-05-16T10:00:00.000Z");

function item(patch: Partial<RunQueueItem>): RunQueueItem {
  return {
    id: "queue-1",
    batchId: "batch-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    status: "queued",
    priority: 1,
    attempts: 0,
    createdAt: "2026-05-16T00:00:00.000Z",
    updatedAt: "2026-05-16T00:00:00.000Z",
    mode: "mock",
    ...patch,
  };
}

describe("runner worker", () => {
  it("selects due queued and failed items, prioritizing scheduled due work", () => {
    expect(selectDueQueueItems({
      items: [
        item({ id: "future", nextRunAt: "2026-05-16T11:00:00.000Z", priority: 1 }),
        item({ id: "running", status: "running", priority: 1 }),
        item({ id: "failed-due", status: "failed", nextRunAt: "2026-05-16T09:00:00.000Z", priority: 3 }),
        item({ id: "queued-now", status: "queued", priority: 2 }),
        item({ id: "queued-due", status: "queued", nextRunAt: "2026-05-16T09:30:00.000Z", priority: 1 }),
      ],
      now,
      limit: 2,
    }).map((queueItem) => queueItem.id)).toEqual(["queued-due", "failed-due"]);
  });

  it("summarizes worker results by queue status", () => {
    expect(summarizeRunnerWorkerRun([
      { queueItem: item({ id: "completed", status: "completed" }) },
      { queueItem: item({ id: "paused", status: "paused" }) },
      { queueItem: item({ id: "failed", status: "failed" }) },
    ])).toEqual({
      processed: 3,
      completed: 1,
      paused: 1,
      failed: 1,
      running: 0,
    });
  });
});
