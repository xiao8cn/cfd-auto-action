import type { Artifact } from "@/lib/types";
export { getArtifactRoot, isViewableArtifact, resolveLocalArtifactPath as resolveArtifactPath } from "@/lib/artifact-storage";

export function artifactContentType(artifact: Artifact) {
  if (artifact.kind === "screenshot") {
    return "image/png";
  }
  if (artifact.uri?.endsWith(".json")) {
    return "application/json; charset=utf-8";
  }
  if (artifact.kind === "html-snapshot" || artifact.kind === "visual-diff") {
    return "text/html; charset=utf-8";
  }
  return "text/plain; charset=utf-8";
}
