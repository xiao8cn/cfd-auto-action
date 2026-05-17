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

  it("derives structured requirements from assisted page text without storing the raw text", () => {
    const observation = createAssistedObservation({
      humanTaskId: "task-2",
      runId: "run-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      stage: "profile",
      url: "https://app.plus500.com/profile",
      pageText: [
        "Create an individual or professional account.",
        "Suitability questions include trading experience and risk tolerance.",
        "Upload passport and proof of address before deposit.",
      ].join(" "),
      fieldHints: ["First name", "Last name", "Date of birth", "Phone number optional"],
      requiredFields: ["Country of residence"],
      operatorNotes: "Observed schema only.",
      createdAt: "2026-05-17T10:05:00.000Z",
    });

    expect(observation.snapshotJson).toMatchObject({
      requiredFields: expect.arrayContaining(["country of residence", "date of birth", "first name", "last name"]),
      optionalFields: ["phone number"],
      accountTypeOptions: ["individual", "professional"],
      suitabilityQuestions: ["risk tolerance", "trading experience"],
      documentsRequested: ["passport", "proof of address"],
      depositGateState: "after-poa",
      operatorNotes: "Observed schema only.",
    });
    expect(JSON.stringify(observation)).not.toContain("Create an individual");
  });

  it("uses broker-specific deep flow hints to classify assisted page stage", () => {
    const observation = createAssistedObservation({
      humanTaskId: "task-3",
      runId: "run-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      stage: "signup",
      url: "https://app.plus500.com/account/questionnaire",
      pageText: "Tell us about your trading experience, risk tolerance, employment status, and source of funds.",
      fieldHints: ["Trading experience", "Risk tolerance"],
      createdAt: "2026-05-17T10:10:00.000Z",
    });

    expect(observation).toMatchObject({
      stage: "suitability",
      sensitivity: "non-sensitive",
      detectedLabels: expect.arrayContaining([
        "deep-flow-stage:suitability",
        "broker-stage:plus500:suitability",
        "suitability-question:source of funds",
      ]),
      snapshotJson: {
        suitabilityQuestions: expect.arrayContaining(["trading experience", "risk tolerance", "source of funds"]),
      },
    });
  });

  it("marks explicitly selected deep stages as observed even when URL text is sparse", () => {
    const observation = createAssistedObservation({
      humanTaskId: "task-4",
      runId: "run-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      stage: "deposit-gate",
      url: "https://app.plus500.com/account",
      requiredFields: ["minimum deposit", "payment method availability"],
      depositGateState: "after-poa",
      createdAt: "2026-05-17T10:15:00.000Z",
    });

    expect(observation).toMatchObject({
      stage: "deposit-gate",
      sensitivity: "non-sensitive",
      detectedLabels: expect.arrayContaining([
        "deep-flow-stage:deposit-gate",
        "broker-stage:plus500:deposit-gate",
      ]),
      snapshotJson: {
        requiredFields: ["minimum deposit", "payment method availability"],
        depositGateState: "after-poa",
      },
    });
  });

  it("preserves detected labels from a browser takeover observation draft", () => {
    const observation = createAssistedObservation({
      humanTaskId: "task-5",
      runId: "run-1",
      brokerId: "fp-markets",
      brokerName: "FP Markets",
      stage: "profile",
      url: "https://portal.fpmarkets.com/sc-EN/register",
      fieldHints: ["First Name", "Last Name", "Country"],
      detectedLabels: [
        "deep-flow-stage:profile",
        "broker-stage:fp-markets:profile",
        "deep-flow-hint:fp-markets-profile",
        "profile-form-observed:signup-preflight",
        "required-field:first name",
        "required-field:last name",
      ],
      createdAt: "2026-05-17T10:20:00.000Z",
    });

    expect(observation.detectedLabels).toEqual(expect.arrayContaining([
      "deep-flow-stage:profile",
      "broker-stage:fp-markets:profile",
      "deep-flow-hint:fp-markets-profile",
      "profile-form-observed:signup-preflight",
      "required-field:first name",
      "required-field:country",
    ]));
  });
});
