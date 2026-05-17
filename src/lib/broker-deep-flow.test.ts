import { describe, expect, it } from "vitest";
import { classifyBrokerDeepFlowObservation } from "@/lib/broker-deep-flow";
import { getBrokerScriptProfile } from "@/lib/broker-script-profiles";

describe("broker deep flow observation", () => {
  it("classifies Plus500 profile and suitability pages from broker-specific hints", () => {
    const profile = getBrokerScriptProfile("plus500");

    const profileObservation = classifyBrokerDeepFlowObservation(profile, {
      url: "https://app.plus500.com/account/profile",
      bodyText: "Complete your personal details. Country of residence and date of birth are required.",
      fieldHints: ["First name", "Last name", "Date of birth"],
    });
    const suitabilityObservation = classifyBrokerDeepFlowObservation(profile, {
      url: "https://app.plus500.com/account/questionnaire",
      bodyText: "Tell us about your trading experience, risk tolerance, income, and source of funds.",
      fieldHints: ["Trading experience", "Risk tolerance"],
    });

    expect(profileObservation).toMatchObject({
      stage: "profile",
      sensitive: false,
      labels: expect.arrayContaining([
        "deep-flow-stage:profile",
        "broker-stage:plus500:profile",
        "required-field:first name",
        "required-field:date of birth",
      ]),
    });
    expect(suitabilityObservation).toMatchObject({
      stage: "suitability",
      sensitive: false,
      labels: expect.arrayContaining([
        "deep-flow-stage:suitability",
        "broker-stage:plus500:suitability",
        "suitability-question:trading experience",
        "suitability-question:risk tolerance",
        "suitability-question:source of funds",
      ]),
    });
  });

  it("classifies KYC, POA, and deposit gate pages without bypassing checkpoints", () => {
    const profile = getBrokerScriptProfile("plus500");

    const kycObservation = classifyBrokerDeepFlowObservation(profile, {
      url: "https://app.plus500.com/account/verify/identity",
      bodyText: "Upload a passport or national ID to verify your identity.",
      fieldHints: ["Identity document type"],
    });
    const poaObservation = classifyBrokerDeepFlowObservation(profile, {
      url: "https://app.plus500.com/account/verify/address",
      bodyText: "Upload proof of address, utility bill, or bank statement.",
    });
    const depositObservation = classifyBrokerDeepFlowObservation(profile, {
      url: "https://app.plus500.com/deposit",
      bodyText: "Deposit is available after KYC verification and proof of address approval.",
    });

    expect(kycObservation).toMatchObject({
      stage: "kyc",
      sensitive: true,
      humanTaskReason: "kyc",
      labels: expect.arrayContaining(["document-requested:passport", "document-requested:national id"]),
    });
    expect(poaObservation).toMatchObject({
      stage: "poa",
      sensitive: true,
      humanTaskReason: "poa",
      labels: expect.arrayContaining(["document-requested:proof of address", "document-requested:utility bill"]),
    });
    expect(depositObservation).toMatchObject({
      stage: "deposit-gate",
      sensitive: false,
      labels: expect.arrayContaining(["deposit-gate:after-poa"]),
    });
  });

  it.each([
    {
      brokerId: "etoro",
      url: "https://www.etoro.com/app/verification",
      bodyText: "Verify your identity by uploading a passport or government identity document.",
      expectedStage: "kyc",
      expectedHint: "etoro-kyc",
      expectedLabels: ["document-requested:passport", "document-requested:government identity document"],
    },
    {
      brokerId: "avatrade",
      url: "https://my.avatrade.com/account/appropriateness",
      bodyText: "Complete the appropriateness questionnaire with trading experience and financial knowledge.",
      expectedStage: "suitability",
      expectedHint: "avatrade-suitability",
      expectedLabels: ["suitability-question:trading experience"],
    },
    {
      brokerId: "fp-markets",
      url: "https://portal.fpmarkets.com/funding/deposit",
      bodyText: "Deposit is locked until identity verification and proof of address approval are complete.",
      expectedStage: "deposit-gate",
      expectedHint: "fp-markets-deposit-gate",
      expectedLabels: ["deposit-gate:after-poa"],
    },
    {
      brokerId: "fusion-markets",
      url: "https://hub.fusionmarkets.com/verification/address",
      bodyText: "Upload a utility bill or bank statement as proof of address.",
      expectedStage: "poa",
      expectedHint: "fusion-markets-poa",
      expectedLabels: ["document-requested:proof of address", "document-requested:utility bill"],
    },
  ])("classifies $brokerId with broker-specific deep-flow hints", ({ brokerId, url, bodyText, expectedStage, expectedHint, expectedLabels }) => {
    const observation = classifyBrokerDeepFlowObservation(getBrokerScriptProfile(brokerId), {
      url,
      bodyText,
    });

    expect(observation).toMatchObject({
      stage: expectedStage,
      matchedHintId: expectedHint,
      labels: expect.arrayContaining([
        `broker-stage:${brokerId}:${expectedStage}`,
        `deep-flow-hint:${expectedHint}`,
        ...expectedLabels,
      ]),
    });
  });
});
