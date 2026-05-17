import { describe, expect, it } from "vitest";
import { getAssistedObservationTemplate } from "@/lib/assisted-observation-template";

describe("assisted observation templates", () => {
  it("returns Plus500-specific assisted observation hints without field values", () => {
    const template = getAssistedObservationTemplate({
      brokerId: "plus500",
      brokerName: "Plus500",
      reason: "kyc",
    });

    expect(template).toMatchObject({
      brokerId: "plus500",
      brokerName: "Plus500",
      profileId: "plus500-cfd-onboarding-v1",
    });
    expect(template.stages[0]).toMatchObject({
      stage: "kyc",
      documentHints: expect.arrayContaining(["passport", "national id", "driver license", "selfie or liveness check"]),
    });
    expect(JSON.stringify(template)).not.toMatch(/passport number|date of birth value|real id/i);
  });

  it("falls back to the generic template and prioritizes task reason stage", () => {
    const template = getAssistedObservationTemplate({
      brokerId: "unknown-broker",
      brokerName: "Unknown Broker",
      reason: "poa",
    });

    expect(template).toMatchObject({
      brokerId: "unknown-broker",
      brokerName: "Unknown Broker",
      profileId: "generic-onboarding-v1",
    });
    expect(template.stages[0].stage).toBe("poa");
    expect(template.safetyNotes.join(" ")).toContain("Do not enter or store field values");
  });

  it.each([
    ["etoro", "eToro", "kyc", "etoro-cfd-onboarding-v1", "proof of identity"],
    ["avatrade", "AvaTrade", "suitability", "avatrade-cfd-onboarding-v1", "appropriateness questionnaire"],
    ["fp-markets", "FP Markets", "manual-review", "fp-markets-cfd-onboarding-v1", "funding"],
    ["fusion-markets", "Fusion Markets", "poa", "fusion-markets-cfd-onboarding-v1", "hub address verification"],
  ] as const)("generates %s assisted observation templates from broker deep-flow hints", (brokerId, brokerName, reason, profileId, expectedHint) => {
    const template = getAssistedObservationTemplate({
      brokerId,
      brokerName,
      reason,
    });

    expect(template).toMatchObject({
      brokerId,
      brokerName,
      profileId,
    });
    expect(JSON.stringify(template.stages)).toContain(expectedHint);
    expect(JSON.stringify(template)).not.toMatch(/passport number|date of birth value|real id/i);
  });
});
