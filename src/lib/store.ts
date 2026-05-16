import { createBestBrokersSnapshot } from "@/lib/bestbrokers";
import { createMockRunnerEvents, materializeRunnerEvents } from "@/lib/runner";
import type {
  Artifact,
  AutomationRun,
  BestBrokersSnapshot,
  BrokerMatrixRow,
  ChangeRecord,
  FlowStage,
  FlowStep,
  HumanTask,
} from "@/lib/types";

type StoreState = {
  sourceSnapshot: BestBrokersSnapshot;
  runs: AutomationRun[];
  steps: FlowStep[];
  artifacts: Artifact[];
  humanTasks: HumanTask[];
  changes: ChangeRecord[];
};

const stages: FlowStage[] = [
  "source-monitor",
  "official-site",
  "signup",
  "email-verification",
  "profile",
  "suitability",
  "kyc",
  "poa",
  "deposit-gate",
];

const initialSnapshot = createBestBrokersSnapshot({
  capturedAt: "2026-05-16T01:30:00.000Z",
  topN: 20,
  sourceStatus: "fallback-seed",
});

const firstRun = materializeRunnerEvents(initialSnapshot.targets[0], createMockRunnerEvents(initialSnapshot.targets[0]));
const secondRun = materializeRunnerEvents(initialSnapshot.targets[1], createMockRunnerEvents(initialSnapshot.targets[1]));
secondRun.run.status = "completed";
secondRun.run.summary = "Reached profile stage in mock run; no defensive challenge encountered before stop point.";
secondRun.humanTasks = [];

const state: StoreState = {
  sourceSnapshot: initialSnapshot,
  runs: [firstRun.run, secondRun.run],
  steps: [...firstRun.steps, ...secondRun.steps],
  artifacts: [...firstRun.artifacts, ...secondRun.artifacts],
  humanTasks: [...firstRun.humanTasks],
  changes: [
    {
      id: "change-rank-activtrades",
      brokerId: "activtrades",
      brokerName: "ActivTrades",
      changedArea: "BestBrokers Top 20",
      severity: "medium",
      analystDecision: "new",
      summary: "Initial Top 20 snapshot created from BestBrokers source seed. Awaiting live refresh confirmation.",
      createdAt: "2026-05-16T01:35:00.000Z",
    },
    {
      id: "change-kyc-admiral",
      brokerId: "admiral-markets",
      brokerName: "Admiral Markets",
      currentRunId: secondRun.run.id,
      changedArea: "Onboarding copy",
      severity: "low",
      analystDecision: "new",
      summary: "Mock run detected a profile-stage wording change candidate for analyst review.",
      createdAt: "2026-05-16T01:42:00.000Z",
    },
  ],
};

export function getSourceSnapshot() {
  return state.sourceSnapshot;
}

export function replaceSourceSnapshot(snapshot: BestBrokersSnapshot) {
  state.sourceSnapshot = snapshot;
}

export function listBrokerTargets() {
  return state.sourceSnapshot.targets;
}

export function listRuns() {
  return [...state.runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function getRunDetail(id: string) {
  const run = state.runs.find((item) => item.id === id);
  if (!run) {
    return undefined;
  }

  return {
    run,
    steps: state.steps.filter((step) => step.runId === id),
    artifacts: state.artifacts.filter((artifact) => artifact.runId === id),
    humanTasks: state.humanTasks.filter((task) => task.runId === id),
  };
}

export function listHumanTasks() {
  return [...state.humanTasks].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function completeHumanTask(id: string, operator = "local-operator") {
  const task = state.humanTasks.find((item) => item.id === id);
  if (!task) {
    return undefined;
  }

  task.status = "completed";
  task.completedAt = new Date().toISOString();
  task.operator = operator;
  task.auditTrail.push(`Completed by ${operator}. Runner may resume from the same browser session.`);
  return task;
}

export function listChanges() {
  return [...state.changes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function startMockRun(brokerId: string) {
  const target = state.sourceSnapshot.targets.find((broker) => broker.id === brokerId);
  if (!target) {
    return undefined;
  }

  const materialized = materializeRunnerEvents(target, createMockRunnerEvents(target));
  state.runs.unshift(materialized.run);
  state.steps.push(...materialized.steps);
  state.artifacts.push(...materialized.artifacts);
  state.humanTasks.push(...materialized.humanTasks);
  return materialized;
}

export function getBrokerMatrix(): BrokerMatrixRow[] {
  return state.sourceSnapshot.targets.map((target) => {
    const runs = state.runs.filter((run) => run.brokerId === target.id);
    const latestRun = runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
    const runSteps = latestRun ? state.steps.filter((step) => step.runId === latestRun.id) : [];
    const stageStatuses = Object.fromEntries(stages.map((stage) => [stage, "not-run"])) as BrokerMatrixRow["stageStatuses"];

    for (const step of runSteps) {
      stageStatuses[step.stage] = step.status;
    }

    return {
      ...target,
      latestRun,
      stageStatuses,
      openHumanTasks: state.humanTasks.filter((task) => task.brokerId === target.id && task.status === "open").length,
      changeCount: state.changes.filter((change) => change.brokerId === target.id).length,
    };
  });
}

export function getOperationalSummary() {
  const rows = getBrokerMatrix();
  return {
    topN: state.sourceSnapshot.topN,
    sourceStatus: state.sourceSnapshot.sourceStatus,
    sourceCapturedAt: state.sourceSnapshot.capturedAt,
    targets: rows.length,
    enabledTargets: rows.filter((row) => row.enabled).length,
    runs: state.runs.length,
    pausedRuns: state.runs.filter((run) => run.status === "paused").length,
    openHumanTasks: state.humanTasks.filter((task) => task.status === "open").length,
    changes: state.changes.length,
  };
}
