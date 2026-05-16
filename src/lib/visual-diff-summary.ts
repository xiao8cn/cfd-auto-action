import type { Artifact, ChangeRecord, VisualDiffSummary } from "@/lib/types";

export function createVisualDiffSummaries(
  artifacts: Artifact[],
  changes: ChangeRecord[],
): VisualDiffSummary[] {
  const changesByArtifactId = new Map<string, ChangeRecord>();
  for (const change of changes) {
    const artifactId = change.notes?.match(/Visual diff artifact:\s*([^\s]+)/)?.[1];
    if (artifactId) {
      changesByArtifactId.set(artifactId, change);
    }
  }

  return artifacts
    .filter((artifact) => artifact.kind === "visual-diff")
    .map((artifact) => {
      const change = changesByArtifactId.get(artifact.id);
      return {
        artifact,
        change,
        stage: change?.changedArea.replace(/^Screenshot diff:\s*/i, "") || "unknown",
        baselineRunId: change?.baselineRunId,
        currentRunId: change?.currentRunId ?? artifact.runId,
      };
    });
}
