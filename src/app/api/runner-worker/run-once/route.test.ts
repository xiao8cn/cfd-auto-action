import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  runDueQueueItems: vi.fn(async () => ({
    processedAt: "2026-05-16T10:00:00.000Z",
    selected: [{ id: "queue-1" }],
    results: [{ queueItem: { id: "queue-1", status: "paused" } }],
    summary: {
      processed: 1,
      completed: 0,
      paused: 1,
      failed: 0,
      running: 0,
    },
  })),
}));

describe("runner worker run-once API", () => {
  it("runs due queue items with a caller-provided limit", async () => {
    const store = await import("@/lib/store");
    const { POST } = await import("./route");

    const response = await POST(new Request("http://127.0.0.1/api/runner-worker/run-once", {
      method: "POST",
      body: JSON.stringify({ limit: 1 }),
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      summary: {
        processed: 1,
        paused: 1,
      },
    });
    expect(store.runDueQueueItems).toHaveBeenCalledWith({
      limit: 1,
      triggerType: "api",
      operator: "local-operator",
      recoverStaleRunning: true,
    });
  });
});
