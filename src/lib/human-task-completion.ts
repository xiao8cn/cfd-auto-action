import type { HumanTask } from "@/lib/types";

export function canCreateResumeCheckpointForTask(task: HumanTask) {
  return task.status === "open";
}
