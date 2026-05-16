import { describe, expect, it } from "vitest";
import { selectStartableQueueItems } from "@/lib/run-batch-queue";
import type { RunQueueItem } from "@/lib/types";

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

describe("run batch queue selection", () => {
  it("starts queued and failed items in priority order", () => {
    expect(selectStartableQueueItems([
      item({ id: "completed", status: "completed", priority: 1 }),
      item({ id: "failed", status: "failed", priority: 3 }),
      item({ id: "queued", status: "queued", priority: 2 }),
    ])).toEqual([
      item({ id: "queued", status: "queued", priority: 2 }),
      item({ id: "failed", status: "failed", priority: 3 }),
    ]);
  });

  it("does not restart running paused completed skipped or cancelled items", () => {
    expect(selectStartableQueueItems([
      item({ id: "running", status: "running" }),
      item({ id: "paused", status: "paused" }),
      item({ id: "completed", status: "completed" }),
      item({ id: "skipped", status: "skipped" }),
      item({ id: "cancelled", status: "cancelled" }),
    ])).toEqual([]);
  });
});
