import type { AssistedObservation, HumanTask, HumanTaskWithEvidence, TestInboxEvidence } from "@/lib/types";

export function attachEvidenceToHumanTasks(
  tasks: HumanTask[],
  evidence: TestInboxEvidence[],
  observations: AssistedObservation[] = [],
): HumanTaskWithEvidence[] {
  const evidenceByTaskId = new Map<string, TestInboxEvidence[]>();
  const observationsByTaskId = new Map<string, AssistedObservation[]>();

  for (const item of evidence) {
    const list = evidenceByTaskId.get(item.humanTaskId) ?? [];
    list.push(item);
    evidenceByTaskId.set(item.humanTaskId, list);
  }

  for (const item of observations) {
    const list = observationsByTaskId.get(item.humanTaskId) ?? [];
    list.push(item);
    observationsByTaskId.set(item.humanTaskId, list);
  }

  return tasks.map((task) => ({
    ...task,
    inboxEvidence: (evidenceByTaskId.get(task.id) ?? [])
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
    assistedObservations: (observationsByTaskId.get(task.id) ?? [])
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
  }));
}
