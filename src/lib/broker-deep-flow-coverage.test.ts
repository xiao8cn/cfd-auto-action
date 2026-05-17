import { describe, expect, it } from "vitest";
import { createDeepFlowCoverage } from "@/lib/broker-deep-flow-coverage";
import { getBrokerScriptProfile } from "@/lib/broker-script-profiles";

describe("broker deep flow coverage", () => {
  it("summarizes broker-specific deep-flow stages for matrix pages", () => {
    expect(createDeepFlowCoverage(getBrokerScriptProfile("etoro"), [
      observedStep("profile", ["broker-stage:etoro:profile"]),
      observedStep("kyc", ["deep-flow-stage:kyc", "broker-stage:etoro:kyc"]),
    ])).toEqual({
      stageCount: 5,
      supportedStages: ["profile", "suitability", "kyc", "poa", "deposit-gate"],
      brokerSpecificHintCount: 5,
      missingStages: [],
      observedStages: ["profile", "kyc"],
      observedStageCount: 2,
      unobservedStages: ["suitability", "poa", "deposit-gate"],
      observationLevel: "partial-deep",
      nextStage: "suitability",
      nextAction: "Continue assisted observation at suitability.",
      historicallyComparable: true,
      summary: "5/5 stages scripted with 5 broker-specific hints",
      observedSummary: "2/5 deep stages observed from runs; next suitability",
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
      observationLevel: "not-started",
      nextStage: "profile",
      nextAction: "Run live probe to calibrate signup and observe profile.",
      historicallyComparable: false,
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
      observedStageCount: 0,
      unobservedStages: ["profile", "suitability", "kyc", "poa", "deposit-gate"],
      observationLevel: "not-started",
      nextStage: "profile",
      nextAction: "Run live probe to calibrate signup and observe profile.",
      historicallyComparable: false,
      summary: "5/5 stages scripted with 5 broker-specific hints",
      observedSummary: "0/5 deep stages observed from runs; next profile",
    });
  });

  it("distinguishes signup-entry calibration from deep-flow observation", () => {
    expect(createDeepFlowCoverage(getBrokerScriptProfile("plus500"), [
      observedStep("source-monitor", ["source:bestbrokers-cfd"]),
      observedStep("official-site", ["profile-hit:plus500-cfd-onboarding-v1"]),
      observedStep("signup", ["signup-preflight:reached", "required-field:email", "required-field:password"]),
    ])).toMatchObject({
      observedStages: [],
      observedStageCount: 0,
      observationLevel: "entry-calibrated",
      nextStage: "profile",
      nextAction: "Operator handoff is ready; complete signup/email checkpoint, then save a profile observation.",
      historicallyComparable: false,
      observedSummary: "Signup entry calibrated; no deep stages observed yet; next profile",
    });
  });

  it("marks full deep-stage coverage as historically comparable", () => {
    expect(createDeepFlowCoverage(getBrokerScriptProfile("plus500"), [
      observedStep("profile", ["broker-stage:plus500:profile"]),
      observedStep("suitability", ["broker-stage:plus500:suitability"]),
      observedStep("kyc", ["broker-stage:plus500:kyc"]),
      observedStep("poa", ["broker-stage:plus500:poa"]),
      observedStep("deposit-gate", ["broker-stage:plus500:deposit-gate"]),
    ])).toMatchObject({
      observedStageCount: 5,
      observationLevel: "deep-covered",
      nextStage: undefined,
      nextAction: "Run another comparable broker run to build historical diffs.",
      historicallyComparable: true,
      observedSummary: "5/5 deep stages observed from runs; ready for historical comparison",
    });
  });
});

function observedStep(stage: "source-monitor" | "official-site" | "signup" | "profile" | "suitability" | "kyc" | "poa" | "deposit-gate", detectedLabels: string[]) {
  return {
    id: `step-${stage}`,
    runId: "run-1",
    stage,
    url: `https://broker.test/${stage}`,
    status: "passed" as const,
    startedAt: "2026-05-17T10:00:00.000Z",
    endedAt: "2026-05-17T10:01:00.000Z",
    detectedLabels,
    notes: "Observed.",
    sensitive: stage === "kyc" || stage === "poa",
  };
}
