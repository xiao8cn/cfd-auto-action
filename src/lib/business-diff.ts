import type {
  Artifact,
  BusinessDiff,
  BusinessDiffCategory,
  BusinessSnapshotJson,
  ChangeSeverity,
  FlowStage,
  StepBusinessSnapshot,
} from "@/lib/types";

export function createBusinessDiffs({
  brokerId,
  brokerName,
  currentRunId,
  baselineRunId,
  baselineSnapshots,
  currentSnapshots,
  currentArtifacts = [],
}: {
  brokerId: string;
  brokerName: string;
  currentRunId: string;
  baselineRunId?: string;
  baselineSnapshots: StepBusinessSnapshot[];
  currentSnapshots: StepBusinessSnapshot[];
  currentArtifacts?: Pick<Artifact, "id" | "stepId">[];
}): BusinessDiff[] {
  const baselineByStage = new Map(baselineSnapshots.map((snapshot) => [snapshot.stage, snapshot]));
  const evidenceArtifactIdsByStep = currentArtifacts.reduce((map, artifact) => {
    const artifacts = map.get(artifact.stepId) ?? [];
    artifacts.push(artifact.id);
    map.set(artifact.stepId, artifacts);
    return map;
  }, new Map<string, string[]>());

  return currentSnapshots
    .map((current) => {
      const baseline = baselineByStage.get(current.stage);
      const evidenceArtifactIds = evidenceArtifactIdsByStep.get(current.stepId) ?? [];
      if (!baselineRunId || !baseline) {
        return createInitialDiff({ brokerId, brokerName, currentRunId, current, evidenceArtifactIds });
      }
      if (baseline.comparableHash === current.comparableHash) {
        return undefined;
      }
      return createChangedDiff({ brokerId, brokerName, currentRunId, baselineRunId, baseline, current, evidenceArtifactIds });
    })
    .filter((diff): diff is BusinessDiff => Boolean(diff));
}

function createInitialDiff({
  brokerId,
  brokerName,
  currentRunId,
  current,
  evidenceArtifactIds,
}: {
  brokerId: string;
  brokerName: string;
  currentRunId: string;
  current: StepBusinessSnapshot;
  evidenceArtifactIds: string[];
}): BusinessDiff {
  const category = categoryForStage(current.stage);
  const label = stageLabel(current.stage);
  return {
    id: `business-diff-${current.stepId}-initial`,
    brokerId,
    brokerName,
    currentRunId,
    stage: current.stage,
    category,
    severity: "low",
    title: initialDiffTitle(current.stage, label),
    summary: initialDiffSummary(current.stage, label),
    afterJson: current.snapshotJson,
    evidenceArtifactIds,
    decision: "new",
    createdAt: new Date().toISOString(),
  };
}

function initialDiffTitle(stage: FlowStage, label: string) {
  return stage === "profile"
    ? "Initial profile captured"
    : `Initial ${label} profile captured`;
}

function initialDiffSummary(stage: FlowStage, label: string) {
  return stage === "profile"
    ? "Initial profile business requirements captured for baseline comparison."
    : `Initial ${label} business profile captured for baseline comparison.`;
}

function createChangedDiff({
  brokerId,
  brokerName,
  currentRunId,
  baselineRunId,
  baseline,
  current,
  evidenceArtifactIds,
}: {
  brokerId: string;
  brokerName: string;
  currentRunId: string;
  baselineRunId: string;
  baseline: StepBusinessSnapshot;
  current: StepBusinessSnapshot;
  evidenceArtifactIds: string[];
}): BusinessDiff {
  const severity = classifySeverity(baseline.snapshotJson, current.snapshotJson, current.stage);
  const addedDocuments = addedItems(baseline.snapshotJson.documentsRequested, current.snapshotJson.documentsRequested);
  const addedRequiredFields = addedItems(baseline.snapshotJson.requiredFields, current.snapshotJson.requiredFields);
  const summary = addedDocuments.length > 0
    ? `New document requirements detected: ${addedDocuments.join(", ")}.`
    : addedRequiredFields.length > 0
      ? `New required fields detected: ${addedRequiredFields.join(", ")}.`
    : `${stageLabel(current.stage)} business requirements changed.`;

  return {
    id: `business-diff-${current.stepId}`,
    brokerId,
    brokerName,
    baselineRunId,
    currentRunId,
    stage: current.stage,
    category: categoryForStage(current.stage),
    severity,
    title: `${stageLabel(current.stage)} requirements changed`,
    summary,
    beforeJson: baseline.snapshotJson,
    afterJson: current.snapshotJson,
    evidenceArtifactIds,
    decision: severity === "high" ? "needs-follow-up" : "new",
    createdAt: new Date().toISOString(),
  };
}

export function classifySeverity(
  beforeJson: BusinessSnapshotJson,
  afterJson: BusinessSnapshotJson,
  stage: FlowStage,
): ChangeSeverity {
  if (addedItems(beforeJson.documentsRequested, afterJson.documentsRequested).length > 0) {
    return "high";
  }
  if (addedItems(beforeJson.countryRestrictions, afterJson.countryRestrictions).length > 0) {
    return "high";
  }
  if (
    beforeJson.depositGateState &&
    afterJson.depositGateState &&
    beforeJson.depositGateState !== afterJson.depositGateState &&
    afterJson.depositGateState === "before-kyc"
  ) {
    return "high";
  }
  if (stage === "kyc" || stage === "poa" || stage === "deposit-gate") {
    return "medium";
  }
  return "medium";
}

function addedItems(before: string[] = [], after: string[] = []) {
  const beforeSet = new Set(before.map((item) => item.toLowerCase()));
  return after.filter((item) => !beforeSet.has(item.toLowerCase()));
}

function categoryForStage(stage: FlowStage): BusinessDiffCategory {
  if (stage === "signup") {
    return "signup-fields";
  }
  if (stage === "email-verification") {
    return "email-verification";
  }
  if (stage === "profile") {
    return "profile";
  }
  if (stage === "suitability") {
    return "suitability";
  }
  if (stage === "kyc") {
    return "kyc";
  }
  if (stage === "poa") {
    return "poa";
  }
  if (stage === "deposit-gate") {
    return "deposit-gate";
  }
  return "profile";
}

function stageLabel(stage: FlowStage) {
  return stage === "kyc" ? "KYC" : stage === "poa" ? "POA" : stage.replace(/-/g, " ");
}
