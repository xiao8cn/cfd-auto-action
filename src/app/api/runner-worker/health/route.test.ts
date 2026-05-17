import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  getRunnerWorkerHealth: vi.fn(async () => ({
    checkedAt: "2026-05-17T10:00:00.000Z",
    maxAttempts: 3,
    due: 2,
    delayed: 1,
    running: 0,
    staleRunning: 0,
    paused: 1,
    failedExhausted: 1,
    nextDueAt: "2026-05-17T10:05:00.000Z",
  })),
}));

describe("runner worker health API", () => {
  it("returns queue governance counters", async () => {
    const { GET } = await import("./route");

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.worker).toMatchObject({
      due: 2,
      delayed: 1,
      staleRunning: 0,
      failedExhausted: 1,
      maxAttempts: 3,
    });
  });
});
