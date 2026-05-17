import type { AutomationRun, RunQueueItem } from "@/lib/types";

export type RunnerWorkerResult = {
  queueItem: RunQueueItem;
  run?: AutomationRun;
};

export type RunnerWorkerSummary = {
  processed: number;
  completed: number;
  paused: number;
  failed: number;
  running: number;
  recoveredStale?: number;
};

export type RunnerWorkerHealth = {
  checkedAt: string;
  maxAttempts: number;
  due: number;
  delayed: number;
  running: number;
  staleRunning: number;
  paused: number;
  failedExhausted: number;
  nextDueAt?: string;
};

export type StaleRunningRecoveryPlan = {
  itemId: string;
  attempts: number;
  retryable: boolean;
  nextRunAt?: string;
  recoveredAt: string;
  lastError: string;
  payload: {
    staleRecovery: {
      recoveredAt: string;
      staleForMs: number;
      retryable: boolean;
      nextRunAt?: string;
      attempts: number;
    };
  };
};

const defaultMaxAttempts = 3;
const defaultBaseBackoffMs = 5 * 60 * 1000;
const defaultMaxBackoffMs = 60 * 60 * 1000;
const defaultStaleRunningMs = 15 * 60 * 1000;

export function selectDueQueueItems({
  items,
  now = new Date(),
  limit = 3,
  maxAttempts = defaultMaxAttempts,
}: {
  items: RunQueueItem[];
  now?: Date;
  limit?: number;
  maxAttempts?: number;
}): RunQueueItem[] {
  const nowTime = now.getTime();

  return items
    .filter((item) => item.status === "queued" || item.status === "failed")
    .filter((item) => item.status !== "failed" || item.attempts < maxAttempts)
    .filter((item) => !item.nextRunAt || new Date(item.nextRunAt).getTime() <= nowTime)
    .sort((left, right) => {
      const leftScheduled = Boolean(left.nextRunAt);
      const rightScheduled = Boolean(right.nextRunAt);
      if (leftScheduled !== rightScheduled) {
        return leftScheduled ? -1 : 1;
      }

      if (left.priority !== right.priority) {
        return left.priority - right.priority;
      }

      const leftNext = left.nextRunAt ?? "";
      const rightNext = right.nextRunAt ?? "";
      if (leftNext !== rightNext) {
        if (!leftNext) {
          return 1;
        }
        if (!rightNext) {
          return -1;
        }
        return leftNext.localeCompare(rightNext);
      }

      return left.createdAt.localeCompare(right.createdAt);
    })
    .slice(0, limit);
}

export function computeFailureRetryState({
  attemptsAfterFailure,
  now = new Date(),
  maxAttempts = defaultMaxAttempts,
  baseBackoffMs = defaultBaseBackoffMs,
  maxBackoffMs = defaultMaxBackoffMs,
}: {
  attemptsAfterFailure: number;
  now?: Date;
  maxAttempts?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
}): { retryable: boolean; nextRunAt?: string } {
  if (attemptsAfterFailure >= maxAttempts) {
    return { retryable: false, nextRunAt: undefined };
  }

  const backoffMs = Math.min(
    baseBackoffMs * 2 ** Math.max(0, attemptsAfterFailure - 1),
    maxBackoffMs,
  );

  return {
    retryable: true,
    nextRunAt: new Date(now.getTime() + backoffMs).toISOString(),
  };
}

export function selectStaleRunningQueueItems({
  items,
  now = new Date(),
  staleRunningMs = defaultStaleRunningMs,
  limit,
}: {
  items: RunQueueItem[];
  now?: Date;
  staleRunningMs?: number;
  limit?: number;
}): RunQueueItem[] {
  const nowTime = now.getTime();
  const staleItems = items
    .filter((item) => item.status === "running")
    .filter((item) => nowTime - new Date(item.updatedAt).getTime() >= staleRunningMs)
    .sort((left, right) =>
      new Date(left.updatedAt).getTime() - new Date(right.updatedAt).getTime()
    );

  return typeof limit === "number" ? staleItems.slice(0, limit) : staleItems;
}

export function createStaleRunningRecoveryPlan({
  item,
  now = new Date(),
  staleRunningMs = defaultStaleRunningMs,
  maxAttempts = defaultMaxAttempts,
}: {
  item: RunQueueItem;
  now?: Date;
  staleRunningMs?: number;
  maxAttempts?: number;
}): StaleRunningRecoveryPlan | undefined {
  const staleForMs = now.getTime() - new Date(item.updatedAt).getTime();
  if (item.status !== "running" || staleForMs < staleRunningMs) {
    return undefined;
  }

  const attempts = Math.max(1, item.attempts);
  const retryState = computeFailureRetryState({
    attemptsAfterFailure: attempts,
    now,
    maxAttempts,
  });
  const recoveredAt = now.toISOString();
  const lastError = `Recovered stale running queue item after ${Math.floor(staleForMs / 60000)} minutes without worker completion`;

  return {
    itemId: item.id,
    attempts: item.attempts,
    retryable: retryState.retryable,
    nextRunAt: retryState.nextRunAt,
    recoveredAt,
    lastError,
    payload: {
      staleRecovery: {
        recoveredAt,
        staleForMs,
        retryable: retryState.retryable,
        nextRunAt: retryState.nextRunAt,
        attempts: item.attempts,
      },
    },
  };
}

export function buildRunnerWorkerHealth({
  items,
  now = new Date(),
  maxAttempts = defaultMaxAttempts,
  staleRunningMs = defaultStaleRunningMs,
}: {
  items: RunQueueItem[];
  now?: Date;
  maxAttempts?: number;
  staleRunningMs?: number;
}): RunnerWorkerHealth {
  const nowTime = now.getTime();
  const retryableItems = items.filter((item) =>
    item.status === "queued" || (item.status === "failed" && item.attempts < maxAttempts)
  );
  const delayedItems = retryableItems.filter((item) =>
    item.nextRunAt && new Date(item.nextRunAt).getTime() > nowTime
  );
  const due = retryableItems.length - delayedItems.length;
  const nextDueAt = delayedItems
    .map((item) => item.nextRunAt)
    .filter((value): value is string => Boolean(value))
    .sort()[0];

  return {
    checkedAt: now.toISOString(),
    maxAttempts,
    due,
    delayed: delayedItems.length,
    running: items.filter((item) => item.status === "running").length,
    staleRunning: items.filter((item) =>
      item.status === "running" && nowTime - new Date(item.updatedAt).getTime() >= staleRunningMs
    ).length,
    paused: items.filter((item) => item.status === "paused").length,
    failedExhausted: items.filter((item) => item.status === "failed" && item.attempts >= maxAttempts).length,
    nextDueAt,
  };
}

export function summarizeRunnerWorkerRun(results: RunnerWorkerResult[]): RunnerWorkerSummary {
  return {
    processed: results.length,
    completed: results.filter((result) => result.queueItem.status === "completed").length,
    paused: results.filter((result) => result.queueItem.status === "paused").length,
    failed: results.filter((result) => result.queueItem.status === "failed").length,
    running: results.filter((result) => result.queueItem.status === "running").length,
  };
}
