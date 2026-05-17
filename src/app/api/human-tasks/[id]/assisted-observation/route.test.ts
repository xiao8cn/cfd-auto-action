import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  attachAssistedObservation: vi.fn(async () => ({
    id: "assisted-observation-task-1-kyc",
    humanTaskId: "task-1",
    runId: "run-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    stage: "kyc",
    url: "https://app.plus500.com/kyc",
    snapshotJson: {
      documentsRequested: ["passport", "proof of address"],
      requiredFields: ["date of birth"],
      manualBlockerReason: "identity upload reached",
      operatorNotes: "KYC gate visible after signup.",
    },
    sensitivity: "redacted",
    operator: "local-operator",
  })),
}));

describe("human task assisted observation API", () => {
  it("captures structured assisted-flow observations for a human task", async () => {
    const store = await import("@/lib/store");
    const { POST } = await import("./route");

    const response = await POST(
      new Request("http://127.0.0.1/api/human-tasks/task-1/assisted-observation", {
        method: "POST",
        body: JSON.stringify({
          operator: "local-operator",
          stage: "kyc",
          url: "https://app.plus500.com/kyc",
          requiredFields: ["date of birth"],
          documentsRequested: ["passport", "proof of address"],
          manualBlockerReason: "identity upload reached",
          operatorNotes: "KYC gate visible after signup.",
        }),
      }),
      { params: Promise.resolve({ id: "task-1" }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      observation: {
        humanTaskId: "task-1",
        stage: "kyc",
        snapshotJson: {
          documentsRequested: ["passport", "proof of address"],
        },
      },
    });
    expect(store.attachAssistedObservation).toHaveBeenCalledWith("task-1", {
      operator: "local-operator",
      stage: "kyc",
      url: "https://app.plus500.com/kyc",
      requiredFields: ["date of birth"],
      optionalFields: undefined,
      documentsRequested: ["passport", "proof of address"],
      countryRestrictions: undefined,
      accountTypeOptions: undefined,
      suitabilityQuestions: undefined,
      depositGateState: undefined,
      manualBlockerReason: "identity upload reached",
      operatorNotes: "KYC gate visible after signup.",
    });
  });
});
