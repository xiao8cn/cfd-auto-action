import type { Artifact } from "@/lib/types";
import type { SecurityContext } from "@/lib/security-context";
import type { SensitiveArtifactPolicy } from "@/lib/types";
export { getArtifactRoot, isViewableArtifact, resolveLocalArtifactPath as resolveArtifactPath } from "@/lib/artifact-storage";

export type ArtifactAccessDecision = {
  allowed: boolean;
  status: number;
  reason: "allowed" | "not-viewable" | "sensitive-policy-denied" | "role-denied";
  summary: string;
};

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

export function evaluateArtifactAccess(input: {
  artifact: Artifact;
  context: SecurityContext;
  sensitiveArtifactPolicy: SensitiveArtifactPolicy;
}): ArtifactAccessDecision {
  const { artifact, context, sensitiveArtifactPolicy } = input;

  if (artifact.privacy === "skipped-sensitive" || !artifact.uri) {
    return {
      allowed: false,
      status: 403,
      reason: "not-viewable",
      summary: `Artifact ${artifact.id} is not viewable because raw content was skipped or expired.`,
    };
  }

  if (artifact.privacy === "sensitive-raw") {
    if (sensitiveArtifactPolicy !== "allow-raw-test-only") {
      return {
        allowed: false,
        status: 403,
        reason: "sensitive-policy-denied",
        summary: `Sensitive raw artifact ${artifact.id} is blocked by policy ${sensitiveArtifactPolicy}.`,
      };
    }

    if (context.role === "viewer") {
      return {
        allowed: false,
        status: 403,
        reason: "role-denied",
        summary: `Sensitive raw artifact ${artifact.id} requires operator role.`,
      };
    }
  }

  return {
    allowed: true,
    status: 200,
    reason: "allowed",
    summary: `Artifact ${artifact.id} access allowed for ${context.operator}.`,
  };
}
