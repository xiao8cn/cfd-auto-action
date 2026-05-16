import type {
  Artifact,
  ChangeRecord,
  FlowStage,
  VisualDiffDecision,
  VisualDiffDecisionStatus,
} from "@/lib/types";

export function createVisualDiffDecision(input: {
  artifactId: string;
  brokerId: string;
  brokerName: string;
  stage: FlowStage;
  decision: VisualDiffDecisionStatus;
  operator: string;
  notes: string;
  createdAt?: string;
}): VisualDiffDecision {
  const createdAt = input.createdAt ?? new Date().toISOString();
  return {
    id: `visual-diff-decision-${input.artifactId}-${createdAt}`,
    artifactId: input.artifactId,
    brokerId: input.brokerId,
    brokerName: input.brokerName,
    stage: input.stage,
    decision: input.decision,
    operator: input.operator,
    notes: input.notes,
    createdAt,
    auditTrail: [`${createdAt}: ${input.operator} marked ${input.artifactId} as ${input.decision}. ${input.notes}`],
  };
}

export function chooseAcceptedBaseline(input: {
  brokerId: string;
  stage: FlowStage;
  artifacts: Artifact[];
  changes: ChangeRecord[];
}): Artifact | undefined {
  const acceptedArtifactIds = new Set(
    input.changes
      .filter((change) => change.brokerId === input.brokerId)
      .filter((change) => change.changedArea === `Screenshot diff: ${input.stage}`)
      .filter((change) => change.analystDecision === "accepted")
      .map((change) => change.notes?.match(/Visual diff artifact:\s*([^;\s]+)/)?.[1])
      .filter((id): id is string => Boolean(id)),
  );

  return input.artifacts
    .filter((artifact) => acceptedArtifactIds.has(artifact.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

export function latestAcceptedVisualDiffDecisionsByStage(
  decisions: VisualDiffDecision[],
): VisualDiffDecision[] {
  const latestByStage = new Map<FlowStage, VisualDiffDecision>();

  for (const decision of decisions) {
    if (decision.decision !== "accepted") {
      continue;
    }

    const current = latestByStage.get(decision.stage);
    if (!current || decision.createdAt > current.createdAt) {
      latestByStage.set(decision.stage, decision);
    }
  }

  return [...latestByStage.values()].sort((a, b) => a.stage.localeCompare(b.stage));
}
