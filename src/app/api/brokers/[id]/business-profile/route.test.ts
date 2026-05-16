import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  getBrokerBusinessProfile: vi.fn(async (id: string) => {
    if (id === "missing") {
      return undefined;
    }

    return {
      broker: {
        id,
        name: "Fusion Markets",
        canonicalUrl: "https://fusionmarkets.com/",
        bestBrokersReviewUrl: "https://www.bestbrokers.com/reviews/fusion-markets/",
        bestBrokersRank: 1,
        jurisdictions: ["ASIC"],
        enabled: true,
        scriptProfile: "fusion-markets-cfd-onboarding-v1",
        riskNotes: "",
        auditStatus: "approved",
        auditNotes: "",
        source: "bestbrokers",
        sourceCapturedAt: "2026-05-16T00:00:00.000Z",
        sourceAttributes: { regulators: ["ASIC"] },
      },
      businessSnapshots: [
        {
          id: "snapshot-kyc",
          runId: "run-1",
          stepId: "step-kyc",
          stage: "kyc",
          snapshotJson: {
            requiredFields: ["identity document type"],
            documentsRequested: ["government identity document"],
          },
          sensitivity: "sensitive-skipped",
          comparableHash: "hash",
          createdAt: "2026-05-16T00:00:00.000Z",
        },
      ],
      businessDiffs: [],
      visualDiffs: [],
      openHumanTasks: [],
    };
  }),
}));

describe("broker business profile API", () => {
  it("returns current business requirements summarized from snapshots", async () => {
    const { GET } = await import("./route");

    const response = await GET(
      new Request("http://127.0.0.1/api/brokers/fusion-markets/business-profile"),
      { params: Promise.resolve({ id: "fusion-markets" }) },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.currentRequirements).toEqual([
      expect.objectContaining({
        stage: "kyc",
        requiredFields: ["identity document type"],
        documentsRequested: ["government identity document"],
      }),
    ]);
  });

  it("returns 404 when the broker is missing", async () => {
    const { GET } = await import("./route");

    const response = await GET(
      new Request("http://127.0.0.1/api/brokers/missing/business-profile"),
      { params: Promise.resolve({ id: "missing" }) },
    );

    expect(response.status).toBe(404);
  });
});
