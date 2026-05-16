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
};

export function selectDueQueueItems({
  items,
  now = new Date(),
  limit = 3,
}: {
  items: RunQueueItem[];
  now?: Date;
  limit?: number;
}): RunQueueItem[] {
  const nowTime = now.getTime();

  return items
    .filter((item) => item.status === "queued" || item.status === "failed")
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

export function summarizeRunnerWorkerRun(results: RunnerWorkerResult[]): RunnerWorkerSummary {
  return {
    processed: results.length,
    completed: results.filter((result) => result.queueItem.status === "completed").length,
    paused: results.filter((result) => result.queueItem.status === "paused").length,
    failed: results.filter((result) => result.queueItem.status === "failed").length,
    running: results.filter((result) => result.queueItem.status === "running").length,
  };
}
