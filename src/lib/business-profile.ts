import type { BusinessSnapshotJson, FlowStage, StepBusinessSnapshot } from "@/lib/types";

const profileSummaryStages: FlowStage[] = ["signup", "profile", "suitability", "kyc", "poa", "deposit-gate"];

export type BusinessProfileStageSummary = BusinessSnapshotJson & {
  stage: FlowStage;
  sensitivity: StepBusinessSnapshot["sensitivity"];
  updatedAt: string;
};

export function summarizeBusinessProfile(
  snapshots: StepBusinessSnapshot[],
): BusinessProfileStageSummary[] {
  const latestByStage = new Map<FlowStage, StepBusinessSnapshot>();

  for (const snapshot of snapshots) {
    if (!profileSummaryStages.includes(snapshot.stage)) {
      continue;
    }
    const current = latestByStage.get(snapshot.stage);
    if (!current || snapshot.createdAt > current.createdAt) {
      latestByStage.set(snapshot.stage, snapshot);
    }
  }

  return profileSummaryStages
    .map((stage) => latestByStage.get(stage))
    .filter((snapshot): snapshot is StepBusinessSnapshot => Boolean(snapshot))
    .map((snapshot) => ({
      stage: snapshot.stage,
      sensitivity: snapshot.sensitivity,
      updatedAt: snapshot.createdAt,
      ...snapshot.snapshotJson,
    }));
}
