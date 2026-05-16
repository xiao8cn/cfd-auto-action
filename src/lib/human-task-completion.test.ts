import { describe, expect, it } from "vitest";
import { canCreateResumeCheckpointForTask } from "@/lib/human-task-completion";
import type { HumanTask } from "@/lib/types";

function task(status: HumanTask["status"]): HumanTask {
  return {
    id: "task-1",
    runId: "run-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    reason: "email",
    browserSessionRef: "session-1",
    instructions: "Complete email verification.",
    status,
    createdAt: "2026-05-16T00:00:00.000Z",
    auditTrail: [],
  };
}

describe("human task completion", () => {
  it("only creates resume checkpoints for open tasks", () => {
    expect(canCreateResumeCheckpointForTask(task("open"))).toBe(true);
    expect(canCreateResumeCheckpointForTask(task("completed"))).toBe(false);
    expect(canCreateResumeCheckpointForTask(task("in-progress"))).toBe(false);
    expect(canCreateResumeCheckpointForTask(task("cancelled"))).toBe(false);
  });
});
