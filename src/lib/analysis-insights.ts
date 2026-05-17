import type { BrokerMatrixRow, BusinessDiff, ChangeSeverity, FlowStage, HumanTask } from "@/lib/types";

export type AnalysisPriority = {
  severity: ChangeSeverity;
  brokerId?: string;
  brokerName?: string;
  stage?: FlowStage;
  title: string;
  summary: string;
};

export type StageRisk = {
  stage: FlowStage;
  high: number;
  medium: number;
  low: number;
  open: number;
};

export type BrokerRisk = {
  brokerId: string;
  brokerName: string;
  score: number;
  openBusinessDiffs: number;
  openHumanTasks: number;
  profileNeedsMaintenance: boolean;
  reasons: string[];
};

export type AnalysisInsights = {
  generatedAt: string;
  priorityQueue: AnalysisPriority[];
  stageRisks: StageRisk[];
  brokerRisks: BrokerRisk[];
};

export function createAnalysisInsights({
  generatedAt = new Date().toISOString(),
  matrix,
  businessDiffs,
  humanTasks,
}: {
  generatedAt?: string;
  matrix: BrokerMatrixRow[];
  businessDiffs: BusinessDiff[];
  humanTasks: HumanTask[];
}): AnalysisInsights {
  const openBusinessDiffs = businessDiffs.filter((diff) => diff.decision === "new" || diff.decision === "needs-follow-up");
  const openTasks = humanTasks.filter((task) => task.status === "open" || task.status === "in-progress");

  return {
    generatedAt,
    priorityQueue: createPriorityQueue({ matrix, openBusinessDiffs, openTasks }),
    stageRisks: createStageRisks(businessDiffs),
    brokerRisks: createBrokerRisks({ matrix, openBusinessDiffs, openTasks }),
  };
}

function createPriorityQueue({
  matrix,
  openBusinessDiffs,
  openTasks,
}: {
  matrix: BrokerMatrixRow[];
  openBusinessDiffs: BusinessDiff[];
  openTasks: HumanTask[];
}) {
  const priorities: AnalysisPriority[] = [
    ...openBusinessDiffs
      .filter((diff) => diff.severity === "high")
      .map((diff) => ({
        severity: diff.severity,
        brokerId: diff.brokerId,
        brokerName: diff.brokerName,
        stage: diff.stage,
        title: diff.title,
        summary: diff.summary,
      })),
    ...openTasks.map((task) => ({
      severity: task.reason === "kyc" || task.reason === "poa" ? "high" as const : "medium" as const,
      brokerId: task.brokerId,
      brokerName: task.brokerName,
      title: `${task.brokerName} blocked by ${task.reason}`,
      summary: task.instructions,
    })),
    ...matrix
      .filter((broker) => broker.profileQuality.needsMaintenance)
      .map((broker) => ({
        severity: "medium" as const,
        brokerId: broker.id,
        brokerName: broker.name,
        title: `${broker.name} script profile needs maintenance`,
        summary: broker.profileQuality.summary,
      })),
  ];

  return priorities
    .sort((a, b) => severityWeight(b.severity) - severityWeight(a.severity))
    .slice(0, 8);
}

function createStageRisks(businessDiffs: BusinessDiff[]): StageRisk[] {
  const byStage = new Map<FlowStage, StageRisk>();
  for (const diff of businessDiffs) {
    const current = byStage.get(diff.stage) ?? {
      stage: diff.stage,
      high: 0,
      medium: 0,
      low: 0,
      open: 0,
    };
    current[diff.severity] += 1;
    if (diff.decision === "new" || diff.decision === "needs-follow-up") {
      current.open += 1;
    }
    byStage.set(diff.stage, current);
  }

  return Array.from(byStage.values())
    .sort((a, b) => stageScore(b) - stageScore(a));
}

function createBrokerRisks({
  matrix,
  openBusinessDiffs,
  openTasks,
}: {
  matrix: BrokerMatrixRow[];
  openBusinessDiffs: BusinessDiff[];
  openTasks: HumanTask[];
}): BrokerRisk[] {
  return matrix
    .map((broker) => {
      const brokerDiffs = openBusinessDiffs.filter((diff) => diff.brokerId === broker.id);
      const brokerTasks = openTasks.filter((task) => task.brokerId === broker.id);
      const profileNeedsMaintenance = broker.profileQuality.needsMaintenance;
      const score = brokerDiffs.reduce((sum, diff) => sum + severityWeight(diff.severity), 0)
        + brokerTasks.length * 2
        + (profileNeedsMaintenance ? 2 : 0);

      return {
        brokerId: broker.id,
        brokerName: broker.name,
        score,
        openBusinessDiffs: brokerDiffs.length,
        openHumanTasks: brokerTasks.length,
        profileNeedsMaintenance,
        reasons: [
          brokerDiffs.length > 0 ? `${brokerDiffs.length} open business changes` : undefined,
          brokerTasks.length > 0 ? `${brokerTasks.length} open human tasks` : undefined,
          profileNeedsMaintenance ? "script profile maintenance" : undefined,
        ].filter((item): item is string => Boolean(item)),
      };
    })
    .filter((broker) => broker.score > 0)
    .sort((a, b) => b.score - a.score || a.brokerName.localeCompare(b.brokerName))
    .slice(0, 12);
}

function stageScore(stage: StageRisk) {
  return stage.high * severityWeight("high") + stage.medium * severityWeight("medium") + stage.low * severityWeight("low") + stage.open;
}

function severityWeight(severity: ChangeSeverity) {
  return severity === "high" ? 5 : severity === "medium" ? 3 : 1;
}
