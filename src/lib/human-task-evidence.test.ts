import { describe, expect, it } from "vitest";
import { attachEvidenceToHumanTasks } from "@/lib/human-task-evidence";
import type { AssistedObservation, HumanTask, TestInboxEvidence } from "@/lib/types";

describe("human task evidence", () => {
  it("attaches inbox evidence to matching tasks in newest-first order", () => {
    const tasks = [task("task-1"), task("task-2")];
    const evidence = [
      inboxEvidence("older", "task-1", "2026-05-16T09:00:00.000Z"),
      inboxEvidence("newer", "task-1", "2026-05-16T10:00:00.000Z"),
    ];

    const observations = [
      observation("obs-older", "task-1", "2026-05-16T09:30:00.000Z"),
      observation("obs-newer", "task-1", "2026-05-16T10:30:00.000Z"),
    ];

    expect(attachEvidenceToHumanTasks(tasks, evidence, observations)).toEqual([
      expect.objectContaining({
        id: "task-1",
        inboxEvidence: [
          expect.objectContaining({ id: "newer" }),
          expect.objectContaining({ id: "older" }),
        ],
        assistedObservations: [
          expect.objectContaining({ id: "obs-newer" }),
          expect.objectContaining({ id: "obs-older" }),
        ],
      }),
      expect.objectContaining({
        id: "task-2",
        inboxEvidence: [],
        assistedObservations: [],
      }),
    ]);
  });
});

function task(id: string): HumanTask {
  return {
    id,
    runId: "run-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    reason: "email",
    browserSessionRef: "session-1",
    instructions: "Complete email verification.",
    status: "open",
    createdAt: "2026-05-16T08:00:00.000Z",
    auditTrail: [],
  };
}

function observation(id: string, humanTaskId: string, createdAt: string): AssistedObservation {
  return {
    id,
    humanTaskId,
    runId: "run-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    stage: "kyc",
    url: "https://broker.test/kyc",
    snapshotJson: { documentsRequested: ["passport"] },
    sensitivity: "redacted",
    operator: "local-operator",
    createdAt,
    auditTrail: [],
  };
}

function inboxEvidence(id: string, humanTaskId: string, createdAt: string): TestInboxEvidence {
  return {
    id,
    humanTaskId,
    runId: "run-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    subject: "Verify",
    links: [],
    redactedTextPreview: "Code [code-redacted]",
    operator: "local-operator",
    createdAt,
    auditTrail: [],
  };
}
