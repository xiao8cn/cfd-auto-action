import { describe, expect, it } from "vitest";
import { createAssistedObservation } from "@/lib/assisted-observation";

describe("assisted observations", () => {
  it("normalizes operator stage observations without storing field values", () => {
    const observation = createAssistedObservation({
      humanTaskId: "task-1",
      runId: "run-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      stage: "kyc",
      url: "https://app.plus500.com/kyc",
      requiredFields: ["Date of birth", " date of birth ", "Country"],
      documentsRequested: ["Passport", "Proof of Address"],
      manualBlockerReason: "Identity upload reached",
      operatorNotes: "Operator saw KYC gate; no values recorded.",
      operator: "local-operator",
      createdAt: "2026-05-17T10:00:00.000Z",
    });

    expect(observation).toMatchObject({
      id: "assisted-observation-task-1-kyc-2026-05-17T10:00:00.000Z",
      stage: "kyc",
      sensitivity: "redacted",
      snapshotJson: {
        requiredFields: ["date of birth", "country"],
        documentsRequested: ["passport", "proof of address"],
        manualBlockerReason: "Identity upload reached",
        operatorNotes: "Sensitive operator notes redacted.",
      },
    });
    expect(JSON.stringify(observation.snapshotJson)).not.toContain("passport number");
  });
});
