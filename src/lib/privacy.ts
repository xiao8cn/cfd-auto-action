import type { Artifact, ArtifactKind, FlowStage, SensitiveArtifactPolicy } from "@/lib/types";

const sensitiveStages = new Set<FlowStage>(["kyc", "poa", "suitability"]);

const sensitiveUrlPatterns = [
  /kyc/i,
  /identity/i,
  /verification/i,
  /verify/i,
  /document/i,
  /passport/i,
  /national[-_ ]?id/i,
  /proof[-_ ]?of[-_ ]?address/i,
  /poa/i,
  /liveness/i,
  /selfie/i,
];

export function isSensitiveStep(input: { stage: FlowStage; url: string; labels?: string[] }) {
  if (sensitiveStages.has(input.stage)) {
    return true;
  }

  const labelText = input.labels?.join(" ") ?? "";
  return sensitiveUrlPatterns.some((pattern) => pattern.test(input.url) || pattern.test(labelText));
}

export function createArtifactPolicy(input: {
  runId: string;
  stepId: string;
  kind: ArtifactKind;
  stage: FlowStage;
  url: string;
  requestedUri?: string;
  labels?: string[];
  sensitiveArtifactPolicy?: SensitiveArtifactPolicy;
}): Artifact {
  const createdAt = new Date().toISOString();
  const policy = input.sensitiveArtifactPolicy ?? "allow-raw-test-only";
  const sensitive = isSensitiveStep({
    stage: input.stage,
    url: input.url,
    labels: input.labels,
  });

  if (sensitive && input.kind === "screenshot" && policy !== "allow-raw-test-only") {
    return {
      id: `artifact-${input.stepId}-${input.kind}`,
      runId: input.runId,
      stepId: input.stepId,
      kind: input.kind,
      privacy: "skipped-sensitive",
      skippedReason: "Sensitive KYC/POA or identity-verification page. Raw screenshot was not persisted.",
      createdAt,
      retentionDays: 0,
    };
  }

  return {
    id: `artifact-${input.stepId}-${input.kind}`,
    runId: input.runId,
    stepId: input.stepId,
    kind: input.kind,
    privacy: sensitive ? "sensitive-raw" : "non-sensitive",
    uri: input.requestedUri,
    createdAt,
    retentionDays: 30,
  };
}
