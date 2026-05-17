import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  getBrokerById: vi.fn(async (id: string) => id === "plus500"
    ? {
        id: "plus500",
        name: "Plus500",
      }
    : undefined),
}));

describe("broker assisted observation template API", () => {
  it("returns the broker-specific assisted observation template", async () => {
    const { GET } = await import("./route");

    const response = await GET(
      new Request("http://127.0.0.1/api/brokers/plus500/assisted-observation-template?reason=kyc"),
      { params: Promise.resolve({ id: "plus500" }) },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.template).toMatchObject({
      brokerId: "plus500",
      profileId: "plus500-cfd-onboarding-v1",
    });
    expect(body.template.stages[0].stage).toBe("kyc");
  });

  it("returns 404 for unknown brokers", async () => {
    const { GET } = await import("./route");

    const response = await GET(
      new Request("http://127.0.0.1/api/brokers/missing/assisted-observation-template"),
      { params: Promise.resolve({ id: "missing" }) },
    );

    expect(response.status).toBe(404);
  });
});
