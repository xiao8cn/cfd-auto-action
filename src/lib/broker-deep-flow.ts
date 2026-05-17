import { businessLabelsFromPageText } from "@/lib/business-labels";
import type { BrokerScriptProfile, DeepFlowStageHint } from "@/lib/broker-script-profiles";
import type { FlowStage, HumanTaskReason } from "@/lib/types";

export type BrokerDeepFlowObservationInput = {
  url: string;
  bodyText: string;
  fieldHints?: string[];
};

export type BrokerDeepFlowObservation = {
  stage?: FlowStage;
  sensitive: boolean;
  humanTaskReason?: HumanTaskReason;
  matchedHintId?: string;
  labels: string[];
};

export function classifyBrokerDeepFlowObservation(
  profile: BrokerScriptProfile,
  input: BrokerDeepFlowObservationInput,
): BrokerDeepFlowObservation {
  const matchedHint = selectDeepFlowHint(profile.deepFlowHints, input);
  const businessLabels = businessLabelsFromPageText(input);

  if (!matchedHint) {
    return {
      sensitive: false,
      labels: businessLabels,
    };
  }

  return {
    stage: matchedHint.stage,
    sensitive: matchedHint.sensitive,
    humanTaskReason: reasonForStage(matchedHint.stage),
    matchedHintId: matchedHint.id,
    labels: [
      `deep-flow-stage:${matchedHint.stage}`,
      `broker-stage:${profile.brokerId}:${matchedHint.stage}`,
      `deep-flow-hint:${matchedHint.id}`,
      ...businessLabels,
    ],
  };
}

function selectDeepFlowHint(
  hints: DeepFlowStageHint[],
  input: BrokerDeepFlowObservationInput,
) {
  const scored = hints
    .map((hint) => ({
      hint,
      score: scoreHint(hint, input),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored[0]?.hint;
}

function scoreHint(hint: DeepFlowStageHint, input: BrokerDeepFlowObservationInput) {
  const url = input.url.toLowerCase();
  const bodyText = input.bodyText.toLowerCase();
  const fields = (input.fieldHints ?? []).join(" ").toLowerCase();
  const urlScore = hint.urlIncludes.filter((value) => url.includes(value.toLowerCase())).length * 4;
  const textScore = hint.textMatches.filter((value) => bodyText.includes(value.toLowerCase())).length * 2;
  const fieldScore = hint.fieldMatches.filter((value) => fields.includes(value.toLowerCase())).length * 3;
  return urlScore + textScore + fieldScore;
}

function reasonForStage(stage: FlowStage): HumanTaskReason | undefined {
  if (stage === "kyc") {
    return "kyc";
  }
  if (stage === "poa") {
    return "poa";
  }
  return undefined;
}
