import type { BrokerScriptProfile } from "@/lib/broker-script-profiles";
import type { FlowStage } from "@/lib/types";

const deepFlowStages: FlowStage[] = ["profile", "suitability", "kyc", "poa", "deposit-gate"];

export type BrokerDeepFlowCoverage = {
  supportedStages: FlowStage[];
  missingStages: FlowStage[];
  stageCount: number;
  brokerSpecificHintCount: number;
  summary: string;
};

export function createDeepFlowCoverage(profile: BrokerScriptProfile): BrokerDeepFlowCoverage {
  const supportedStages = deepFlowStages.filter((stage) =>
    profile.deepFlowHints.some((hint) => hint.stage === stage),
  );
  const missingStages = deepFlowStages.filter((stage) => !supportedStages.includes(stage));
  const brokerSpecificHintCount = profile.deepFlowHints.filter((hint) => hint.brokerSpecific).length;

  return {
    supportedStages,
    missingStages,
    stageCount: supportedStages.length,
    brokerSpecificHintCount,
    summary: createSummary(supportedStages.length, brokerSpecificHintCount, missingStages),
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
