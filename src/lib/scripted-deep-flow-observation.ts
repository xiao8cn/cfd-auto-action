import { classifyBrokerDeepFlowObservation } from "@/lib/broker-deep-flow";
import { getBrokerScriptProfile } from "@/lib/broker-script-profiles";
import { businessLabelsFromPageText, businessSnapshotFromLabels } from "@/lib/business-labels";
import type { BrowserSessionObservationDraft } from "@/lib/types";

export type ScriptedDeepFlowObservationInput = {
  brokerId: string;
  brokerName: string;
  currentUrl: string;
  title?: string;
  bodyText: string;
  fieldHints?: string[];
};

export function createScriptedDeepFlowObservation(
  input: ScriptedDeepFlowObservationInput,
): BrowserSessionObservationDraft {
  const fieldHints = input.fieldHints ?? [];
  const profile = getBrokerScriptProfile(input.brokerId);
  const deepObservation = classifyBrokerDeepFlowObservation(profile, {
    url: input.currentUrl,
    bodyText: input.bodyText,
    fieldHints,
  });
  const detectedLabels = deepObservation.labels.length > 0
    ? deepObservation.labels
    : businessLabelsFromPageText({
      bodyText: input.bodyText,
      fieldHints,
    });

  return {
    brokerId: input.brokerId,
    brokerName: input.brokerName,
    currentUrl: input.currentUrl,
    title: input.title || undefined,
    suggestedStage: deepObservation.stage,
    sensitivity: deepObservation.sensitive ? "redacted" : "non-sensitive",
    fieldHints,
    detectedLabels,
    snapshotJson: businessSnapshotFromLabels(detectedLabels),
  };
}
