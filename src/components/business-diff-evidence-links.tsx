import type { BusinessDiff } from "@/lib/types";

export function BusinessDiffEvidenceLinks({
  diff,
  label,
}: {
  diff: Pick<BusinessDiff, "evidenceArtifactIds">;
  label: string;
}) {
  if (diff.evidenceArtifactIds.length === 0) {
    return null;
  }

  return (
    <div className="inline-actions">
      {diff.evidenceArtifactIds.map((artifactId) => (
        <a className="artifact-link" href={`/api/artifacts/${artifactId}`} target="_blank" rel="noreferrer" key={artifactId}>
          {label}
        </a>
      ))}
    </div>
  );
}
