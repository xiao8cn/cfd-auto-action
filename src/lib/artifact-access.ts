import path from "node:path";
import type { Artifact } from "@/lib/types";

export function getArtifactRoot() {
  return process.env.ARTIFACT_ROOT
    ? path.resolve(process.env.ARTIFACT_ROOT)
    : path.resolve("artifacts");
}

export function isViewableArtifact(artifact: Artifact) {
  return artifact.privacy !== "skipped-sensitive" && Boolean(artifact.uri);
}

export function resolveArtifactPath(artifact: Artifact) {
  if (!isViewableArtifact(artifact) || !artifact.uri) {
    return undefined;
  }

  const root = getArtifactRoot();
  const resolved = path.resolve(artifact.uri);
  const relative = path.relative(root, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return undefined;
  }

  return resolved;
}

export function artifactContentType(artifact: Artifact) {
  if (artifact.kind === "screenshot") {
    return "image/png";
  }
  if (artifact.kind === "html-snapshot" || artifact.kind === "visual-diff") {
    return "text/html; charset=utf-8";
  }
  return "text/plain; charset=utf-8";
}
