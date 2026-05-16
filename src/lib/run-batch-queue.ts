import type { RunQueueItem } from "@/lib/types";

const startableStatuses = new Set<RunQueueItem["status"]>(["queued", "failed"]);

export function selectStartableQueueItems(items: RunQueueItem[]) {
  return items
    .filter((item) => startableStatuses.has(item.status))
    .sort((left, right) => left.priority - right.priority);
}
