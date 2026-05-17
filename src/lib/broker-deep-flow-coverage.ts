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

  return {
    supportedStages,
    missingStages,
    stageCount: supportedStages.length,
    brokerSpecificHintCount,
    observedStages,
    unobservedStages,
    observedStageCount: observedStages.length,
    summary: createSummary(supportedStages.length, brokerSpecificHintCount, missingStages),
    observedSummary: `${observedStages.length}/${deepFlowStages.length} stages observed from runs`,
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
