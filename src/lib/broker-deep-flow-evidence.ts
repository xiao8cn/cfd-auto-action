import type { BrokerDeepFlowEvidence, FlowStage, FlowStep } from "@/lib/types";

const deepFlowStages: FlowStage[] = ["profile", "suitability", "kyc", "poa", "deposit-gate"];

export function summarizeObservedDeepFlowEvidence(
  brokerId: string,
  steps: FlowStep[],
  artifacts: Array<{ id: string; stepId: string; uri?: string }> = [],
): BrokerDeepFlowEvidence[] {
  const latestByStage = new Map<FlowStage, FlowStep>();
  const evidenceArtifactIdsByStep = artifacts.reduce((map, artifact) => {
    if (!artifact.uri) {
      return map;
    }
    const ids = map.get(artifact.stepId) ?? [];
    ids.push(artifact.id);
    map.set(artifact.stepId, ids);
    return map;
  }, new Map<string, string[]>());

  for (const step of steps) {
    if (!isObservedDeepFlowStep(brokerId, step)) {
      continue;
    }

    const current = latestByStage.get(step.stage);
    if (!current || step.startedAt > current.startedAt) {
      latestByStage.set(step.stage, step);
    }
  }

  return deepFlowStages
    .map((stage) => latestByStage.get(stage))
    .filter((step): step is FlowStep => Boolean(step))
    .map((step) => ({
      stage: step.stage,
      stepId: step.id,
      runId: step.runId,
      url: step.url,
      status: step.status,
      observedAt: step.startedAt,
      sensitive: step.sensitive,
      evidenceArtifactIds: evidenceArtifactIdsByStep.get(step.id) ?? [],
      labels: step.detectedLabels.filter((label) =>
        label.startsWith("broker-stage:")
        || label.startsWith("deep-flow-stage:")
        || label.startsWith("required-field:")
        || label.startsWith("optional-field:")
        || label.startsWith("document-requested:")
        || label.startsWith("suitability-question:")
        || label.startsWith("deposit-gate:")
        || label.startsWith("country-restriction:")
      ),
    }));
}

function isObservedDeepFlowStep(brokerId: string, step: FlowStep) {
  return deepFlowStages.includes(step.stage)
    && (
      step.detectedLabels.includes(`broker-stage:${brokerId}:${step.stage}`)
      || step.detectedLabels.includes(`deep-flow-stage:${step.stage}`)
    );
}
