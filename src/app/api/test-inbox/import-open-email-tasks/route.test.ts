import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  importTestInboxEvidenceForOpenEmailTasks: vi.fn(async () => ({
    status: "completed",
    sourcePath: "fixtures/test-inbox.jsonl",
    scannedTasks: 2,
    imported: [{
      id: "test-inbox-evidence-task-1",
      humanTaskId: "task-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      code: "654321",
      links: ["https://plus500.test/verify?token=new"],
    }],
    skipped: [{
      humanTaskId: "task-2",
      brokerId: "avatrade",
      brokerName: "AvaTrade",
      status: "no-match",
    }],
  })),
  recordSecurityAuditEvent: vi.fn(async (event) => event),
}));

describe("open email task inbox import API", () => {
  it("imports authorized inbox evidence for all open email tasks", async () => {
    const store = await import("@/lib/store");
    const { POST } = await import("./route");

    const response = await POST(new Request("http://127.0.0.1/api/test-inbox/import-open-email-tasks", {
      method: "POST",
      headers: {
        "x-otacation-operator": "email-operator",
        "x-otacation-role": "operator",
      },
      body: JSON.stringify({ sourcePath: "fixtures/test-inbox.jsonl" }),
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: "completed",
      imported: [{ humanTaskId: "task-1", code: "654321" }],
      skipped: [{ humanTaskId: "task-2", status: "no-match" }],
      securityAudit: {
        action: "test-inbox.import-open-email-tasks",
        operator: "email-operator",
        outcome: "allowed",
      },
    });
    expect(store.importTestInboxEvidenceForOpenEmailTasks).toHaveBeenCalledWith({
      operator: "email-operator",
      sourcePath: "fixtures/test-inbox.jsonl",
    });
  });
});
