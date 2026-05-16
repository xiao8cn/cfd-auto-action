import type { HumanTask, HumanTaskWithEvidence, TestInboxEvidence } from "@/lib/types";

export function attachEvidenceToHumanTasks(
  tasks: HumanTask[],
  evidence: TestInboxEvidence[],
): HumanTaskWithEvidence[] {
  const evidenceByTaskId = new Map<string, TestInboxEvidence[]>();

  for (const item of evidence) {
    const list = evidenceByTaskId.get(item.humanTaskId) ?? [];
    list.push(item);
    evidenceByTaskId.set(item.humanTaskId, list);
  }

  return tasks.map((task) => ({
    ...task,
    inboxEvidence: (evidenceByTaskId.get(task.id) ?? [])
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
  }));
}
