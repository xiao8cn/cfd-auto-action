import { describe, expect, it } from "vitest";
import {
  buildRunnerWorkerHealth,
  createStaleRunningRecoveryPlan,
  computeFailureRetryState,
  selectDueQueueItems,
  selectStaleRunningQueueItems,
  summarizeRunnerWorkerRun,
} from "@/lib/runner-worker";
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
        item({ id: "exhausted", status: "failed", attempts: 3, nextRunAt: "2026-05-16T09:00:00.000Z", priority: 1 }),
        item({ id: "failed-due", status: "failed", nextRunAt: "2026-05-16T09:00:00.000Z", priority: 3 }),
        item({ id: "queued-now", status: "queued", priority: 2 }),
        item({ id: "queued-due", status: "queued", nextRunAt: "2026-05-16T09:30:00.000Z", priority: 1 }),
      ],
      now,
      maxAttempts: 3,
      limit: 2,
    }).map((queueItem) => queueItem.id)).toEqual(["queued-due", "failed-due"]);
  });

  it("computes exponential retry backoff until max attempts are exhausted", () => {
    expect(computeFailureRetryState({
      attemptsAfterFailure: 1,
      now,
      maxAttempts: 3,
    })).toEqual({
      retryable: true,
      nextRunAt: "2026-05-16T10:05:00.000Z",
    });

    expect(computeFailureRetryState({
      attemptsAfterFailure: 2,
      now,
      maxAttempts: 3,
    })).toEqual({
      retryable: true,
      nextRunAt: "2026-05-16T10:10:00.000Z",
    });

    expect(computeFailureRetryState({
      attemptsAfterFailure: 3,
      now,
      maxAttempts: 3,
    })).toEqual({
      retryable: false,
      nextRunAt: undefined,
    });
  });

  it("selects stale running items by age, oldest first", () => {
    expect(selectStaleRunningQueueItems({
      items: [
        item({ id: "queued", status: "queued", updatedAt: "2026-05-16T08:00:00.000Z" }),
        item({ id: "fresh-running", status: "running", updatedAt: "2026-05-16T09:50:00.000Z" }),
        item({ id: "stale-newer", status: "running", updatedAt: "2026-05-16T09:00:00.000Z" }),
        item({ id: "stale-older", status: "running", updatedAt: "2026-05-16T08:30:00.000Z" }),
      ],
      now,
      staleRunningMs: 45 * 60 * 1000,
    }).map((queueItem) => queueItem.id)).toEqual(["stale-older", "stale-newer"]);
  });

  it("creates stale running recovery plans without incrementing attempts", () => {
    expect(createStaleRunningRecoveryPlan({
      item: item({
        id: "retryable",
        status: "running",
        attempts: 2,
        updatedAt: "2026-05-16T09:00:00.000Z",
      }),
      now,
      maxAttempts: 3,
      staleRunningMs: 45 * 60 * 1000,
    })).toMatchObject({
      itemId: "retryable",
      attempts: 2,
      retryable: true,
      nextRunAt: "2026-05-16T10:10:00.000Z",
      recoveredAt: "2026-05-16T10:00:00.000Z",
    });

    expect(createStaleRunningRecoveryPlan({
      item: item({
        id: "exhausted",
        status: "running",
        attempts: 3,
        updatedAt: "2026-05-16T09:00:00.000Z",
      }),
      now,
      maxAttempts: 3,
      staleRunningMs: 45 * 60 * 1000,
    })).toMatchObject({
      itemId: "exhausted",
      attempts: 3,
      retryable: false,
      nextRunAt: undefined,
    });
  });

  it("summarizes worker health from queue state", () => {
    expect(buildRunnerWorkerHealth({
      items: [
        item({ id: "queued-due", status: "queued" }),
        item({ id: "delayed", status: "failed", attempts: 1, nextRunAt: "2026-05-16T10:30:00.000Z" }),
        item({ id: "exhausted", status: "failed", attempts: 3, nextRunAt: "2026-05-16T09:00:00.000Z" }),
        item({ id: "running", status: "running", updatedAt: "2026-05-16T09:30:00.000Z" }),
        item({ id: "stale-running", status: "running", updatedAt: "2026-05-16T09:00:00.000Z" }),
        item({ id: "paused", status: "paused" }),
      ],
      now,
      maxAttempts: 3,
      staleRunningMs: 45 * 60 * 1000,
    })).toEqual({
      checkedAt: "2026-05-16T10:00:00.000Z",
      maxAttempts: 3,
      due: 1,
      delayed: 1,
      running: 2,
      staleRunning: 1,
      paused: 1,
      failedExhausted: 1,
      nextDueAt: "2026-05-16T10:30:00.000Z",
    });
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
