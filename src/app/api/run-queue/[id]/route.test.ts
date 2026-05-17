import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  updateRunQueueItemGovernance: vi.fn(async () => ({
    id: "queue-1",
    status: "queued",
    attempts: 0,
    nextRunAt: undefined,
    lastError: undefined,
  })),
}));

describe("run queue governance API", () => {
  it("requeues a queue item with operator notes", async () => {
    const store = await import("@/lib/store");
    const { PATCH } = await import("./route");

    const response = await PATCH(
      new Request("http://127.0.0.1/api/run-queue/queue-1", {
        method: "PATCH",
        body: JSON.stringify({
          action: "requeue",
          operator: "local-operator",
          notes: "Retry after selector fix.",
        }),
      }),
      { params: Promise.resolve({ id: "queue-1" }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      queueItem: {
        id: "queue-1",
        status: "queued",
      },
    });
    expect(store.updateRunQueueItemGovernance).toHaveBeenCalledWith("queue-1", {
      action: "requeue",
      operator: "local-operator",
      notes: "Retry after selector fix.",
    });
  });
});
