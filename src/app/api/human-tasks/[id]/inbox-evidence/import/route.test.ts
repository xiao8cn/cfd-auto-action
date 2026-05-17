import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  importTestInboxEvidenceForTask: vi.fn(async () => ({
    status: "imported",
    evidence: {
      id: "test-inbox-evidence-task-1",
      humanTaskId: "task-1",
      code: "654321",
      links: ["https://plus500.test/verify?token=new"],
    },
  })),
}));

describe("human task inbox evidence import API", () => {
  it("imports latest matching evidence from an authorized mailbox source", async () => {
    const store = await import("@/lib/store");
    const { POST } = await import("./route");

    const response = await POST(
      new Request("http://127.0.0.1/api/human-tasks/task-1/inbox-evidence/import", {
        method: "POST",
        body: JSON.stringify({
          operator: "local-operator",
          sourcePath: "fixtures/test-inbox.jsonl",
        }),
      }),
      { params: Promise.resolve({ id: "task-1" }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: "imported",
      evidence: {
        humanTaskId: "task-1",
        code: "654321",
      },
    });
    expect(store.importTestInboxEvidenceForTask).toHaveBeenCalledWith("task-1", {
      operator: "local-operator",
      sourcePath: "fixtures/test-inbox.jsonl",
    });
  });
});
