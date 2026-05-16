export type FlowStage =
  | "source-monitor"
  | "official-site"
  | "signup"
  | "email-verification"
  | "profile"
  | "suitability"
  | "kyc"
  | "poa"
  | "deposit-gate";

export type RunStatus =
  | "queued"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";

export type StepStatus =
  | "pending"
  | "running"
  | "passed"
  | "paused"
  | "failed"
  | "skipped";

export type HumanTaskReason =
  | "cloudflare"
  | "captcha"
  | "slider"
  | "email"
  | "mfa"
  | "liveness"
  | "kyc"
  | "poa"
  | "manual-review";

export type HumanTaskStatus = "open" | "in-progress" | "completed" | "cancelled";

export type ArtifactKind = "screenshot" | "html-snapshot" | "console-log" | "network-log" | "visual-diff";

export type ArtifactPrivacy = "non-sensitive" | "redacted" | "skipped-sensitive";

export type ChangeSeverity = "low" | "medium" | "high";

export type BrokerTarget = {
  id: string;
  name: string;
  canonicalUrl: string;
  bestBrokersReviewUrl: string;
  bestBrokersRank: number;
  previousRank?: number;
  trustScore?: string;
  jurisdictions: string[];
  enabled: boolean;
  scriptProfile: string;
  riskNotes: string;
  source: "bestbrokers";
  sourceCapturedAt: string;
};

export type BestBrokersSnapshot = {
  id: string;
  capturedAt: string;
  sourceUrl: string;
  topN: number;
  brokerCount: number;
  targets: BrokerTarget[];
  sourceStatus: "live" | "fallback-seed";
  notes: string;
};

export type AutomationRun = {
  id: string;
  brokerId: string;
  brokerName: string;
  startedAt: string;
  endedAt?: string;
  status: RunStatus;
  environment: "local-docker" | "local-dev";
  operator?: string;
  summary: string;
};

export type FlowStep = {
  id: string;
  runId: string;
  stage: FlowStage;
  url: string;
  status: StepStatus;
  startedAt: string;
  endedAt?: string;
  detectedLabels: string[];
  notes: string;
  sensitive: boolean;
};

export type HumanTask = {
  id: string;
  runId: string;
  brokerId: string;
  brokerName: string;
  reason: HumanTaskReason;
  browserSessionRef: string;
  instructions: string;
  status: HumanTaskStatus;
  createdAt: string;
  completedAt?: string;
  operator?: string;
  auditTrail: string[];
};

export type Artifact = {
  id: string;
  runId: string;
  stepId: string;
  kind: ArtifactKind;
  privacy: ArtifactPrivacy;
  uri?: string;
  skippedReason?: string;
  createdAt: string;
  retentionDays: number;
};

export type ChangeRecord = {
  id: string;
  brokerId: string;
  brokerName: string;
  baselineRunId?: string;
  currentRunId?: string;
  changedArea: string;
  severity: ChangeSeverity;
  analystDecision: "new" | "accepted" | "ignored";
  summary: string;
  createdAt: string;
};

export type BrokerMatrixRow = BrokerTarget & {
  latestRun?: AutomationRun;
  stageStatuses: Record<FlowStage, StepStatus | "not-run">;
  openHumanTasks: number;
  changeCount: number;
};
