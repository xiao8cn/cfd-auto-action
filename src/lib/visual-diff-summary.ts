import type { Artifact, ChangeRecord, VisualDiffDecision, VisualDiffSummary } from "@/lib/types";

export function createVisualDiffSummaries(
  artifacts: Artifact[],
  changes: ChangeRecord[],
  decisions: VisualDiffDecision[] = [],
): VisualDiffSummary[] {
  const changesByArtifactId = new Map<string, ChangeRecord>();
  for (const change of changes) {
    const artifactId = change.notes?.match(/Visual diff artifact:\s*([^\s]+)/)?.[1];
    if (artifactId) {
      changesByArtifactId.set(artifactId, change);
    }
  }
  const latestDecisionByArtifactId = new Map<string, VisualDiffDecision>();
  for (const decision of decisions) {
    const current = latestDecisionByArtifactId.get(decision.artifactId);
    if (!current || decision.createdAt > current.createdAt) {
      latestDecisionByArtifactId.set(decision.artifactId, decision);
    }
  }

  return artifacts
    .filter((artifact) => artifact.kind === "visual-diff")
    .map((artifact) => {
      const change = changesByArtifactId.get(artifact.id);
      return {
        artifact,
        change,
        reviewDecision: latestDecisionByArtifactId.get(artifact.id),
        stage: change?.changedArea.replace(/^Screenshot diff:\s*/i, "") || "unknown",
        baselineRunId: change?.baselineRunId,
        currentRunId: change?.currentRunId ?? artifact.runId,
      };
    });
}
