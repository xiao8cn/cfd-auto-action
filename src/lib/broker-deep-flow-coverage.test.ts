import { describe, expect, it } from "vitest";
import { createDeepFlowCoverage } from "@/lib/broker-deep-flow-coverage";
import { getBrokerScriptProfile } from "@/lib/broker-script-profiles";

describe("broker deep flow coverage", () => {
  it("summarizes broker-specific deep-flow stages for matrix pages", () => {
    expect(createDeepFlowCoverage(getBrokerScriptProfile("etoro"))).toEqual({
      stageCount: 5,
      supportedStages: ["profile", "suitability", "kyc", "poa", "deposit-gate"],
      brokerSpecificHintCount: 5,
      missingStages: [],
      summary: "5/5 stages scripted with 5 broker-specific hints",
    });
  });

  it("reports missing stages when a profile has partial deep-flow rules", () => {
    const profile = getBrokerScriptProfile("plus500");
    const partialProfile = {
      ...profile,
      deepFlowHints: profile.deepFlowHints.filter((hint) => hint.stage !== "poa"),
    };

    expect(createDeepFlowCoverage(partialProfile)).toMatchObject({
      stageCount: 4,
      missingStages: ["poa"],
      summary: "4/5 stages scripted; missing poa",
    });
  });

  it("does not count generic cloned hints as broker-specific coverage", () => {
    expect(createDeepFlowCoverage(getBrokerScriptProfile("unknown-broker"))).toMatchObject({
      stageCount: 5,
      brokerSpecificHintCount: 0,
      summary: "5/5 stages scripted with generic rules only",
    });
  });

  it.each([
    "fusion-markets",
    "fp-markets",
    "blackbull-markets",
    "pepperstone",
    "global-prime",
    "xm",
    "etoro",
    "avatrade",
    "activtrades",
    "axi",
    "plus500",
  ])("%s has broker-specific deep-flow coverage for every business stage", (brokerId) => {
    expect(createDeepFlowCoverage(getBrokerScriptProfile(brokerId))).toMatchObject({
      stageCount: 5,
      brokerSpecificHintCount: 5,
      missingStages: [],
      summary: "5/5 stages scripted with 5 broker-specific hints",
    });
  });
});
