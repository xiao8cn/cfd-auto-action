import { describe, expect, it } from "vitest";
import { createScriptedDeepFlowObservation } from "@/lib/scripted-deep-flow-observation";

describe("scripted deep flow observation", () => {
  it("creates a structured suitability observation from real page text and field hints", () => {
    const observation = createScriptedDeepFlowObservation({
      brokerId: "plus500",
      brokerName: "Plus500",
      currentUrl: "https://app.plus500.com/account/questionnaire",
      title: "Appropriateness questionnaire",
      bodyText: "Tell us about CFD experience, financial knowledge, source of funds, and risk acknowledgement.",
      fieldHints: ["CFD experience", "Financial knowledge", "Source of funds", "Risk acknowledgement"],
    });

    expect(observation).toMatchObject({
      brokerId: "plus500",
      brokerName: "Plus500",
      currentUrl: "https://app.plus500.com/account/questionnaire",
      suggestedStage: "suitability",
      sensitivity: "non-sensitive",
      detectedLabels: expect.arrayContaining([
        "deep-flow-stage:suitability",
        "broker-stage:plus500:suitability",
        "suitability-question:source of funds",
      ]),
      snapshotJson: {
        requiredFields: expect.arrayContaining(["cfd experience", "financial knowledge", "source of funds"]),
        suitabilityQuestions: expect.arrayContaining(["source of funds"]),
      },
    });
    expect(JSON.stringify(observation)).not.toContain("Tell us about");
  });

  it("keeps KYC pages redacted while preserving requirement metadata", () => {
    const observation = createScriptedDeepFlowObservation({
      brokerId: "plus500",
      brokerName: "Plus500",
      currentUrl: "https://app.plus500.com/account/verify/identity",
      title: "Identity verification",
      bodyText: "Upload a passport, national ID, or driver license. Do not enter document numbers here.",
      fieldHints: ["Identity document type", "Document number"],
    });

    expect(observation).toMatchObject({
      suggestedStage: "kyc",
      sensitivity: "redacted",
      detectedLabels: expect.arrayContaining([
        "deep-flow-stage:kyc",
        "broker-stage:plus500:kyc",
        "document-requested:passport",
        "document-requested:national id",
        "document-requested:driver license",
      ]),
      snapshotJson: {
        requiredFields: expect.arrayContaining(["identity document type", "document number"]),
        documentsRequested: expect.arrayContaining(["passport", "national id", "driver license"]),
      },
    });
    expect(JSON.stringify(observation)).not.toContain("Do not enter document numbers here");
  });
});
