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

export type ArtifactPrivacy = "non-sensitive" | "redacted" | "sensitive-raw" | "skipped-sensitive";

export type ChangeSeverity = "low" | "medium" | "high";

export type TargetAuditStatus = "pending" | "confirmed" | "needs-review";

export type RunBatchTriggerType = "manual" | "scheduled" | "source-change";

export type RunnerWorkerExecutionTrigger = "manual" | "api" | "worker-loop" | "worker-once" | "scheduled";

export type RunnerWorkerExecutionStatus = "running" | "completed" | "failed";

export type RunQueueGovernanceAction = "requeue" | "retry-now" | "cancel";

export type SchedulerExecutionStatus =
  | "created"
  | "skipped-disabled"
  | "skipped-no-targets"
  | "skipped-not-due"
  | "skipped-unsupported-cron"
  | "failed";

export type RunBatchStatus =
  | "queued"
  | "running"
  | "paused"
  | "completed"
  | "completed-with-pauses"
  | "partial-failed"
  | "failed"
  | "cancelled";

export type RunQueueItemStatus =
  | "queued"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "skipped"
  | "cancelled";

export type RunMode = "mock" | "live-probe" | "assisted";

export type ResumeCheckpointStatus = "pending" | "consumed" | "cancelled" | "failed";

export type BrowserSessionStatus =
  | "prepared"
  | "handoff-required"
  | "operator-active"
  | "completed"
  | "expired"
  | "failed";

export type BusinessSnapshotSensitivity = "non-sensitive" | "redacted" | "sensitive-skipped";

export type BusinessDiffCategory =
  | "signup-fields"
  | "email-verification"
  | "profile"
  | "suitability"
  | "kyc"
  | "poa"
  | "deposit-gate"
  | "country-restriction"
  | "regulator-source";

export type BusinessDiffDecision = "new" | "accepted" | "ignored" | "needs-follow-up";
export type ChangeRecordDecision = BusinessDiffDecision;

export type SensitiveArtifactPolicy = "skip-raw" | "redacted-only" | "allow-raw-test-only";

export type ProfileQualityStatus =
  | "not-run"
  | "profile-hit"
  | "generic-fallback"
  | "manual-review"
  | "defensive-pause";

export type BrokerProfileQuality = {
  status: ProfileQualityStatus;
  scriptProfile: string;
  latestRunId?: string;
  matchedHint?: string;
  needsMaintenance: boolean;
  summary: string;
};

export type BrokerDeepFlowCoverage = {
  supportedStages: FlowStage[];
  missingStages: FlowStage[];
  stageCount: number;
  brokerSpecificHintCount: number;
  observedStages: FlowStage[];
  unobservedStages: FlowStage[];
  observedStageCount: number;
  observationLevel: "not-started" | "entry-calibrated" | "partial-deep" | "deep-covered";
  nextStage?: FlowStage;
  nextAction: string;
  historicallyComparable: boolean;
  summary: string;
  observedSummary: string;
};

export type BrokerDeepFlowEvidence = {
  stage: FlowStage;
  stepId: string;
  runId: string;
  url: string;
  status: StepStatus;
  observedAt: string;
  sensitive: boolean;
  evidenceArtifactIds: string[];
  labels: string[];
};

export type ProfileQualitySummary = {
  total: number;
  profileHit: number;
  genericFallback: number;
  manualReview: number;
  defensivePause: number;
  notRun: number;
  maintenanceNeeded: number;
};

export type VisualDiffSummary = {
  artifact: Artifact;
  change?: ChangeRecord;
  reviewDecision?: VisualDiffDecision;
  stage: string;
  baselineRunId?: string;
  currentRunId?: string;
};

export type VisualDiffDecisionStatus = "new" | "accepted" | "ignored" | "needs-follow-up";

export type VisualDiffDecision = {
  id: string;
  artifactId: string;
  brokerId: string;
  brokerName: string;
  stage: FlowStage;
  decision: VisualDiffDecisionStatus;
  operator: string;
  notes: string;
  createdAt: string;
  auditTrail: string[];
};

export type AutomationSettings = {
  id: "default";
  sourceUrl: string;
  defaultRunMode: RunMode;
  scheduleEnabled: boolean;
  scheduleCron: string;
  artifactRetentionDays: number;
  sensitiveArtifactPolicy: SensitiveArtifactPolicy;
  testPersonaRef: string;
  credentialVaultRef: string;
  updatedAt: string;
  updatedBy: string;
  auditTrail: string[];
};

export type AutomationSettingsPatch = Partial<
  Pick<
    AutomationSettings,
    | "sourceUrl"
    | "defaultRunMode"
    | "scheduleEnabled"
    | "scheduleCron"
    | "artifactRetentionDays"
    | "sensitiveArtifactPolicy"
    | "testPersonaRef"
    | "credentialVaultRef"
    | "updatedBy"
  >
>;

export type BrokerSourceAttributes = {
  minDeposit?: string;
  maxLeverage?: string;
  spreadsFrom?: string;
  otherDerivativeProducts?: string;
  countryRestrictions?: string;
  regulators?: string[];
  trustPilotRating?: string;
};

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
  auditStatus: TargetAuditStatus;
  auditNotes: string;
  sourceAttributes: BrokerSourceAttributes;
  riskNotes: string;
  source: "bestbrokers";
  sourceCapturedAt: string;
};

export type BestBrokersSnapshot = {
  id: string;
  capturedAt: string;
  sourceUrl: string;
  targetScope: "cfd-brokers";
  targetCount: number;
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

export type TestInboxEvidence = {
  id: string;
  humanTaskId: string;
  runId: string;
  brokerId: string;
  brokerName: string;
  subject: string;
  code?: string;
  links: string[];
  redactedTextPreview: string;
  operator: string;
  createdAt: string;
  auditTrail: string[];
};

export type HumanTaskWithEvidence = HumanTask & {
  inboxEvidence: TestInboxEvidence[];
  assistedObservations: AssistedObservation[];
};

export type AssistedObservation = {
  id: string;
  humanTaskId: string;
  runId: string;
  brokerId: string;
  brokerName: string;
  stage: FlowStage;
  url: string;
  snapshotJson: BusinessSnapshotJson;
  sensitivity: BusinessSnapshotSensitivity;
  operator: string;
  createdAt: string;
  auditTrail: string[];
};

export type BrowserSession = {
  id: string;
  runId: string;
  humanTaskId?: string;
  brokerId: string;
  brokerName: string;
  status: BrowserSessionStatus;
  pausedStage: FlowStage;
  handoffUrl: string;
  storageStatePath: string;
  contextPath: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  lastKnownUrl?: string;
  takeoverInstructions: string;
  auditTrail: string[];
};

export type BrowserSessionOpenMode = "prepare" | "playwright";

export type BrowserSessionOpenResult = {
  sessionId: string;
  mode: BrowserSessionOpenMode;
  status: BrowserSessionStatus;
  handoffUrl: string;
  storageStatePath: string;
  takeoverId?: string;
  currentUrl?: string;
  headed?: boolean;
  auditMessage: string;
};

export type BrowserSessionTakeoverStatusResult = {
  takeoverId: string;
  active: boolean;
  openedAt?: string;
  currentUrl?: string;
};

export type BrowserSessionObservationDraft = {
  brokerId: string;
  brokerName: string;
  currentUrl: string;
  title?: string;
  suggestedStage?: FlowStage;
  sensitivity: BusinessSnapshotSensitivity;
  fieldHints: string[];
  detectedLabels: string[];
  snapshotJson: BusinessSnapshotJson;
};

export type BrowserSessionCloseResult = {
  takeoverId: string;
  closed: boolean;
  status: BrowserSessionStatus;
  currentUrl?: string;
  storageStateSaved: boolean;
  observationDraft?: BrowserSessionObservationDraft;
  auditMessage: string;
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

export type RunBatch = {
  id: string;
  name: string;
  triggerType: RunBatchTriggerType;
  status: RunBatchStatus;
  requestedBrokerIds: string[];
  startedAt?: string;
  endedAt?: string;
  createdAt: string;
  createdBy: string;
  summary: string;
  mode: RunMode;
};

export type RunQueueItem = {
  id: string;
  batchId: string;
  brokerId: string;
  brokerName: string;
  runId?: string;
  status: RunQueueItemStatus;
  priority: number;
  attempts: number;
  nextRunAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
  mode: RunMode;
};

export type RunnerWorkerExecution = {
  id: string;
  triggerType: RunnerWorkerExecutionTrigger;
  status: RunnerWorkerExecutionStatus;
  startedAt: string;
  endedAt?: string;
  selectedQueueItemIds: string[];
  summary: {
    processed: number;
    completed: number;
    paused: number;
    failed: number;
    running: number;
    recoveredStale?: number;
  };
  error?: string;
  operator: string;
};

export type SchedulerExecution = {
  id: string;
  status: SchedulerExecutionStatus;
  checkedAt: string;
  scheduleCron: string;
  dueAt?: string;
  nextDueAt?: string;
  batchId?: string;
  createdBy: string;
  summary: string;
};

export type ResumeCheckpoint = {
  id: string;
  runId: string;
  humanTaskId: string;
  brokerId: string;
  brokerName: string;
  resumeStage: FlowStage;
  status: ResumeCheckpointStatus;
  browserSessionRef: string;
  operator: string;
  createdAt: string;
  consumedAt?: string;
  auditTrail: string[];
};

export type BusinessSnapshotJson = {
  requiredFields?: string[];
  optionalFields?: string[];
  documentsRequested?: string[];
  countryRestrictions?: string[];
  accountTypeOptions?: string[];
  suitabilityQuestions?: string[];
  depositGateState?: "not-reached" | "before-kyc" | "after-kyc" | "after-poa" | "unknown";
  manualBlockerReason?: string;
  operatorNotes?: string;
};

export type StepBusinessSnapshot = {
  id: string;
  runId: string;
  stepId: string;
  stage: FlowStage;
  snapshotJson: BusinessSnapshotJson;
  sensitivity: BusinessSnapshotSensitivity;
  comparableHash: string;
  createdAt: string;
};

export type BusinessDiff = {
  id: string;
  brokerId: string;
  brokerName: string;
  baselineRunId?: string;
  currentRunId: string;
  stage: FlowStage;
  category: BusinessDiffCategory;
  severity: ChangeSeverity;
  title: string;
  summary: string;
  beforeJson?: BusinessSnapshotJson;
  afterJson: BusinessSnapshotJson;
  evidenceArtifactIds: string[];
  decision: BusinessDiffDecision;
  notes?: string;
  createdAt: string;
};

export type ChangeRecord = {
  id: string;
  brokerId: string;
  brokerName: string;
  baselineRunId?: string;
  currentRunId?: string;
  changedArea: string;
  severity: ChangeSeverity;
  analystDecision: ChangeRecordDecision;
  summary: string;
  notes?: string;
  createdAt: string;
};

export type BrokerMatrixRow = BrokerTarget & {
  latestRun?: AutomationRun;
  stageStatuses: Record<FlowStage, StepStatus | "not-run">;
  openHumanTasks: number;
  changeCount: number;
  profileQuality: BrokerProfileQuality;
  deepFlowCoverage: BrokerDeepFlowCoverage;
};

export type MaterializedLiveProbe = {
  run: AutomationRun;
  steps: FlowStep[];
  artifacts: Artifact[];
  humanTasks: HumanTask[];
  browserSessions: BrowserSession[];
};

export type RunDetail = {
  run: AutomationRun;
  steps: FlowStep[];
  artifacts: Artifact[];
  humanTasks: HumanTaskWithEvidence[];
  browserSessions: BrowserSession[];
  resumeCheckpoints: ResumeCheckpoint[];
  businessSnapshots: StepBusinessSnapshot[];
  businessDiffs: BusinessDiff[];
  visualDiffs: VisualDiffSummary[];
};
