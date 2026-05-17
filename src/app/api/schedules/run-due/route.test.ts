import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  createScheduledRunBatchWithOptions: vi.fn(async () => ({
    skipped: false,
    dueAt: "2026-05-18T09:00:00.000Z",
    nextDueAt: "2026-05-25T08:00:00.000Z",
    queueItems: [{ id: "queue-1" }],
  })),
  listSchedulerExecutions: vi.fn(async () => ([
    { id: "scheduler-execution-1", status: "created" },
  ])),
}));

describe("schedule run-due API", () => {
  it("passes force and operator through for manual scheduled verification", async () => {
    const store = await import("@/lib/store");
    const { POST } = await import("./route");

    const response = await POST(new Request("http://127.0.0.1/api/schedules/run-due", {
      method: "POST",
      body: JSON.stringify({ force: true, operator: "local-operator" }),
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      skipped: false,
      queueItems: [{ id: "queue-1" }],
    });
    expect(store.createScheduledRunBatchWithOptions).toHaveBeenCalledWith({
      force: true,
      createdBy: "local-operator",
    });
  });

  it("returns recent scheduler execution audit rows", async () => {
    const { GET } = await import("./route");

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      executions: [{ id: "scheduler-execution-1", status: "created" }],
    });
  });
});
