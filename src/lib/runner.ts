import { createArtifactPolicy, isSensitiveStep } from "@/lib/privacy";
import { createBrowserSessionForTask } from "@/lib/browser-session";
import type {
  Artifact,
  AutomationRun,
  BrowserSession,
  BrokerTarget,
  FlowStage,
  FlowStep,
  HumanTask,
  HumanTaskReason,
  StepStatus,
} from "@/lib/types";

export type RunnerEvent =
  | {
      type: "step";
      stage: FlowStage;
      url: string;
      status: StepStatus;
      labels?: string[];
      notes: string;
    }
  | {
      type: "artifact-requested";
      stepId: string;
      stage: FlowStage;
      url: string;
      uri: string;
    }
  | {
      type: "human-task";
      reason: HumanTaskReason;
      stage: FlowStage;
      url: string;
      instructions: string;
    }
  | {
      type: "summary";
      status: AutomationRun["status"];
      summary: string;
    };

export type MaterializedRun = {
  run: AutomationRun;
  steps: FlowStep[];
  artifacts: Artifact[];
  humanTasks: HumanTask[];
  browserSessions: BrowserSession[];
};

export function createMockRunnerEvents(target: BrokerTarget): RunnerEvent[] {
  return [
    {
      type: "step",
      stage: "source-monitor",
      url: target.bestBrokersReviewUrl,
      status: "passed",
      labels: ["BestBrokers review source", `Rank ${target.bestBrokersRank}`],
      notes: "Captured BestBrokers rank and review metadata before visiting official site.",
    },
    {
      type: "step",
      stage: "official-site",
      url: target.canonicalUrl,
      status: "passed",
      labels: ["official site", "landing page"],
      notes: "Reached broker official site from the target pool.",
    },
    {
      type: "artifact-requested",
      stepId: "step-2",
      stage: "official-site",
      url: target.canonicalUrl,
      uri: `/artifacts/${target.id}/official-site.png`,
    },
    {
      type: "step",
      stage: "signup",
      url: `${target.canonicalUrl.replace(/\/$/, "")}/signup`,
      status: "passed",
      labels: ["registration", "account opening"],
      notes: "Detected registration entry and captured non-sensitive signup shell.",
    },
    {
      type: "human-task",
      reason: "email",
      stage: "email-verification",
      url: `${target.canonicalUrl.replace(/\/$/, "")}/verify-email`,
      instructions: "Open the test inbox, complete the broker email verification link, then mark this task complete.",
    },
    {
      type: "step",
      stage: "kyc",
      url: `${target.canonicalUrl.replace(/\/$/, "")}/identity-verification`,
      status: "paused",
      labels: ["identity verification", "document upload"],
      notes: "Sensitive identity verification page detected. Runner paused and skipped raw screenshot persistence.",
    },
    {
      type: "artifact-requested",
      stepId: "step-4",
      stage: "kyc",
      url: `${target.canonicalUrl.replace(/\/$/, "")}/identity-verification`,
      uri: `/artifacts/${target.id}/kyc.png`,
    },
    {
      type: "summary",
      status: "paused",
      summary: "Run paused at KYC identity verification. Human operator required; no sensitive screenshot stored.",
    },
  ];
}

export function materializeRunnerEvents(target: BrokerTarget, events: RunnerEvent[]): MaterializedRun {
  const startedAt = new Date().toISOString();
  const runId = `run-${target.id}-${Date.now()}`;
  const run: AutomationRun = {
    id: runId,
    brokerId: target.id,
    brokerName: target.name,
    startedAt,
    status: "running",
    environment: "local-dev",
    summary: "Runner started.",
  };

  const steps: FlowStep[] = [];
  const artifacts: Artifact[] = [];
  const humanTasks: HumanTask[] = [];
  const browserSessions: BrowserSession[] = [];

  for (const event of events) {
    if (event.type === "step") {
      const id = stepIdForRun(runId, steps.length + 1);
      steps.push({
        id,
        runId,
        stage: event.stage,
        url: event.url,
        status: event.status,
        startedAt,
        endedAt: event.status === "passed" || event.status === "failed" ? new Date().toISOString() : undefined,
        detectedLabels: event.labels ?? [],
        notes: event.notes,
        sensitive: isSensitiveStep({
          stage: event.stage,
          url: event.url,
          labels: event.labels,
        }),
      });
    }

    if (event.type === "artifact-requested") {
      const stepNumber = Number(event.stepId.replace("step-", ""));
      artifacts.push(
        createArtifactPolicy({
          runId,
          stepId: Number.isFinite(stepNumber) ? stepIdForRun(runId, stepNumber) : event.stepId,
          kind: "screenshot",
          stage: event.stage,
          url: event.url,
          requestedUri: event.uri,
        }),
      );
    }

    if (event.type === "human-task") {
      const task: HumanTask = {
        id: `task-${runId}-${humanTasks.length + 1}`,
        runId,
        brokerId: target.id,
        brokerName: target.name,
        reason: event.reason,
        browserSessionRef: `pw-session-${runId}`,
        instructions: event.instructions,
        status: "open",
        createdAt: new Date().toISOString(),
        auditTrail: [
          `Runner paused at ${event.stage}. Verification must be completed by an authorized operator.`,
        ],
      };
      humanTasks.push(task);
      browserSessions.push(
        createBrowserSessionForTask(task, {
          handoffUrl: event.url,
          pausedStage: event.stage,
          createdAt: task.createdAt,
        }),
      );
    }

    if (event.type === "summary") {
      run.status = event.status;
      run.summary = event.summary;
      if (event.status === "completed" || event.status === "failed") {
        run.endedAt = new Date().toISOString();
      }
    }
  }

  return { run, steps, artifacts, humanTasks, browserSessions };
}

function stepIdForRun(runId: string, stepNumber: number) {
  return `${runId}-step-${stepNumber}`;
}
