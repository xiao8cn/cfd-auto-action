import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  attachTestInboxEvidence: vi.fn(async () => ({
    id: "test-inbox-evidence-task-1",
    humanTaskId: "task-1",
    runId: "run-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    subject: "Verify your Plus500 account",
    code: "123456",
    links: ["https://broker.test/verify?token=abc"],
    redactedTextPreview: "Code [code-redacted]. Continue at [verification-link-redacted]",
    operator: "local-operator",
    createdAt: "2026-05-16T10:00:00.000Z",
    auditTrail: ["attached"],
  })),
}));

describe("human task inbox evidence API", () => {
  it("attaches authorized inbox evidence to a human task", async () => {
    const store = await import("@/lib/store");
    const { POST } = await import("./route");

    const response = await POST(
      new Request("http://127.0.0.1/api/human-tasks/task-1/inbox-evidence", {
        method: "POST",
        body: JSON.stringify({
          operator: "local-operator",
          subject: "Verify your Plus500 account",
          text: "Code 123456. Continue at https://broker.test/verify?token=abc",
          html: "",
        }),
      }),
      { params: Promise.resolve({ id: "task-1" }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      evidence: {
        humanTaskId: "task-1",
        code: "123456",
      },
    });
    expect(store.attachTestInboxEvidence).toHaveBeenCalledWith("task-1", {
      operator: "local-operator",
      message: {
        subject: "Verify your Plus500 account",
        text: "Code 123456. Continue at https://broker.test/verify?token=abc",
        html: "",
      },
    });
  });
});
