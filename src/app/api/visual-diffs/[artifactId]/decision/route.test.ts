import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  updateVisualDiffDecision: vi.fn(async () => ({
    id: "visual-diff-decision-artifact-1",
    artifactId: "artifact-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    stage: "kyc",
    decision: "accepted",
    operator: "local-operator",
    notes: "Accepted as current KYC baseline.",
    createdAt: "2026-05-16T10:00:00.000Z",
    auditTrail: ["accepted"],
  })),
}));

describe("visual diff decision API", () => {
  it("persists an accepted decision", async () => {
    const { PATCH } = await import("./route");
    const response = await PATCH(
      new Request("http://127.0.0.1/api/visual-diffs/artifact-1/decision", {
        method: "PATCH",
        body: JSON.stringify({
          decision: "accepted",
          operator: "local-operator",
          notes: "Accepted as current KYC baseline.",
        }),
      }),
      { params: Promise.resolve({ artifactId: "artifact-1" }) },
    );

    expect(response.status).toBe(200);
    expect((await response.json()).decision.decision).toBe("accepted");
  });
});
