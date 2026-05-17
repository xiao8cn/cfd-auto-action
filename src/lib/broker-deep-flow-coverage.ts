import type { BrokerScriptProfile } from "@/lib/broker-script-profiles";
import type { FlowStage, FlowStep } from "@/lib/types";

const deepFlowStages: FlowStage[] = ["profile", "suitability", "kyc", "poa", "deposit-gate"];

export type BrokerDeepFlowCoverage = {
  supportedStages: FlowStage[];
  missingStages: FlowStage[];
  stageCount: number;
  brokerSpecificHintCount: number;
  observedStages: FlowStage[];
  unobservedStages: FlowStage[];
  observedStageCount: number;
  observationLevel: "not-started" | "entry-calibrated" | "partial-deep" | "deep-covered";
  nextStage?: FlowStage;
  nextAction: string;
  historicallyComparable: boolean;
  summary: string;
  observedSummary: string;
};

export function createDeepFlowCoverage(
  profile: BrokerScriptProfile,
  observedSteps: Pick<FlowStep, "stage" | "detectedLabels">[] = [],
): BrokerDeepFlowCoverage {
  const supportedStages = deepFlowStages.filter((stage) =>
    profile.deepFlowHints.some((hint) => hint.stage === stage),
  );
  const missingStages = deepFlowStages.filter((stage) => !supportedStages.includes(stage));
  const brokerSpecificHintCount = profile.deepFlowHints.filter((hint) => hint.brokerSpecific).length;
  const observedStages = deepFlowStages.filter((stage) =>
    observedSteps.some((step) => isObservedDeepFlowStage(profile.brokerId, stage, step)),
  );
  const unobservedStages = deepFlowStages.filter((stage) => !observedStages.includes(stage));
  const entryCalibrated = observedSteps.some((step) => isSignupEntryCalibrated(step));
  const observationLevel = createObservationLevel(observedStages.length, entryCalibrated);
  const nextStage = observationLevel === "deep-covered" ? undefined : unobservedStages[0];
  const nextAction = createNextAction(observationLevel, nextStage);

  return {
    supportedStages,
    missingStages,
    stageCount: supportedStages.length,
    brokerSpecificHintCount,
    observedStages,
    unobservedStages,
    observedStageCount: observedStages.length,
    observationLevel,
    nextStage,
    nextAction,
    historicallyComparable: observedStages.length > 0,
    summary: createSummary(supportedStages.length, brokerSpecificHintCount, missingStages),
    observedSummary: createObservedSummary(observedStages.length, observationLevel, nextStage),
  };
}

function createSummary(
  supportedStageCount: number,
  brokerSpecificHintCount: number,
  missingStages: FlowStage[],
) {
  if (missingStages.length > 0) {
    return `${supportedStageCount}/${deepFlowStages.length} stages scripted; missing ${missingStages.join(", ")}`;
  }
  if (brokerSpecificHintCount === 0) {
    return `${supportedStageCount}/${deepFlowStages.length} stages scripted with generic rules only`;
  }
  return `${supportedStageCount}/${deepFlowStages.length} stages scripted with ${brokerSpecificHintCount} broker-specific hints`;
}

function isObservedDeepFlowStage(
  brokerId: string,
  stage: FlowStage,
  step: Pick<FlowStep, "stage" | "detectedLabels">,
) {
  if (step.stage !== stage) {
    return false;
  }

  return step.detectedLabels.includes(`broker-stage:${brokerId}:${stage}`)
    || step.detectedLabels.includes(`deep-flow-stage:${stage}`);
}

function isSignupEntryCalibrated(step: Pick<FlowStep, "stage" | "detectedLabels">) {
  if (step.stage !== "signup") {
    return false;
  }

  return step.detectedLabels.includes("signup-preflight:reached")
    || step.detectedLabels.some((label) => label.startsWith("required-field:"));
}

function createObservationLevel(observedStageCount: number, entryCalibrated: boolean): BrokerDeepFlowCoverage["observationLevel"] {
  if (observedStageCount === deepFlowStages.length) {
    return "deep-covered";
  }
  if (observedStageCount > 0) {
    return "partial-deep";
  }
  if (entryCalibrated) {
    return "entry-calibrated";
  }
  return "not-started";
}

function createNextAction(
  observationLevel: BrokerDeepFlowCoverage["observationLevel"],
  nextStage?: FlowStage,
) {
  if (observationLevel === "deep-covered") {
    return "Run another comparable broker run to build historical diffs.";
  }
  if (observationLevel === "entry-calibrated") {
    return "Operator handoff is ready; complete signup/email checkpoint, then save a profile observation.";
  }
  if (observationLevel === "partial-deep" && nextStage) {
    return `Continue assisted observation at ${nextStage}.`;
  }
  return "Run live probe to calibrate signup and observe profile.";
}

function createObservedSummary(
  observedStageCount: number,
  observationLevel: BrokerDeepFlowCoverage["observationLevel"],
  nextStage?: FlowStage,
) {
  if (observationLevel === "deep-covered") {
    return `${observedStageCount}/${deepFlowStages.length} deep stages observed from runs; ready for historical comparison`;
  }
  if (observationLevel === "entry-calibrated") {
    return "Signup entry calibrated; no deep stages observed yet; next profile";
  }
  const suffix = nextStage ? `; next ${nextStage}` : "";
  return `${observedStageCount}/${deepFlowStages.length} deep stages observed from runs${suffix}`;
}
