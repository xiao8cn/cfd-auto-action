import { fetchBestBrokersSnapshot } from "@/lib/bestbrokers";
import { getDb, waitForInitialSeed } from "@/lib/db";
import type {
  Artifact,
  AssistedObservation,
  AutomationSettings,
  AutomationSettingsPatch,
  AutomationRun,
  BestBrokersSnapshot,
  BrowserSession,
  BrowserSessionCloseResult,
  BrowserSessionOpenResult,
  BrokerMatrixRow,
  BrokerDeepFlowCoverage,
  BrokerSourceAttributes,
  BrokerTarget,
  BrokerDeepFlowEvidence,
  BusinessDiff,
  BusinessSnapshotJson,
  ChangeRecord,
  FlowStage,
  FlowStep,
  HumanTask,
  HumanTaskWithEvidence,
  MaterializedLiveProbe,
  ResumeCheckpoint,
  RunQueueGovernanceAction,
  RunBatch,
  RunDetail,
  RunMode,
  RunQueueItem,
  RunnerWorkerExecution,
  RunnerWorkerExecutionTrigger,
  SchedulerExecution,
  StepBusinessSnapshot,
  TargetAuditStatus,
  TestInboxEvidence,
  VisualDiffDecision,
  VisualDiffDecisionStatus,
  VisualDiffSummary,
} from "@/lib/types";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { createAssistedObservation, type AssistedObservationInput } from "@/lib/assisted-observation";
import {
  DEFAULT_AUTOMATION_SETTINGS,
  applyAutomationSettingsPatch,
} from "@/lib/automation-settings";
import { createAssistedResumeArtifacts } from "@/lib/assisted-artifacts";
import {
  createEmptyArtifactRetentionCleanupResult,
  shouldExpireArtifact,
  type ArtifactRetentionCleanupResult,
} from "@/lib/artifact-retention";
import { deleteArtifactObject } from "@/lib/artifact-storage";
import { createDeepFlowCoverage } from "@/lib/broker-deep-flow-coverage";
import { summarizeObservedDeepFlowEvidence } from "@/lib/broker-deep-flow-evidence";
import { getBrokerScriptProfile } from "@/lib/broker-script-profiles";
import { applyChangeRecordDecision } from "@/lib/change-record";
import { createBusinessDiffs } from "@/lib/business-diff";
import { businessSnapshotFromLabels } from "@/lib/business-labels";
import { createSnapshotForStep } from "@/lib/business-snapshot";
import {
  createVisualDiffDecision,
  latestAcceptedVisualDiffDecisionsByStage,
} from "@/lib/baseline-review";
import { canCreateResumeCheckpointForTask } from "@/lib/human-task-completion";
import { attachEvidenceToHumanTasks } from "@/lib/human-task-evidence";
import { createProfileQuality, summarizeProfileQuality } from "@/lib/profile-quality";
import { createAutomationReport, type AutomationReport } from "@/lib/reporting";
import {
  buildRunnerWorkerHealth,
  createStaleRunningRecoveryPlan,
  computeFailureRetryState,
  selectDueQueueItems,
  selectStaleRunningQueueItems,
  summarizeRunnerWorkerRun,
  type RunnerWorkerHealth,
  type RunnerWorkerResult,
  type RunnerWorkerSummary,
} from "@/lib/runner-worker";
import { selectStartableQueueItems } from "@/lib/run-batch-queue";
import { createScheduledBatchDecision } from "@/lib/scheduled-runs";
import { resolveSensitiveArtifactPolicy, type SecurityAuditEvent } from "@/lib/security-context";
import { ensureSchema } from "@/lib/seed";
import {
  createScreenshotDiffPlan,
  selectScreenshotBaselineRun,
  type ScreenshotStageBaseline,
} from "@/lib/screenshot-diff";
import { createSourceChangeRecords } from "@/lib/source-change";
import { createSourceChangeBatchInput } from "@/lib/source-refresh";
import {
  createOpenEmailTaskImportPlan,
  createTestInboxEvidence,
  parseTestInboxJsonl,
  selectMessageForEmailTask,
  type TestInboxMessage,
} from "@/lib/test-inbox";
import { createVisualDiffSummaries } from "@/lib/visual-diff-summary";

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
const runnerWorkerMaxAttempts = Number(process.env.RUNNER_WORKER_MAX_ATTEMPTS ?? 3);
const runnerWorkerStaleMs = Number(process.env.RUNNER_WORKER_STALE_MS ?? 15 * 60 * 1000);

// ── Row mapping: snake_case DB columns → camelCase TS properties ──

type DbRow = Record<string, unknown>;

function str(row: DbRow, key: string): string {
  return String(row[key] ?? "");
}

function num(row: DbRow, key: string): number {
  return Number(row[key] ?? 0);
}

function optionalStr(row: DbRow, key: string): string | undefined {
  const v = row[key];
  return v === null || v === undefined ? undefined : String(v);
}

function optionalNum(row: DbRow, key: string): number | undefined {
  const v = row[key];
  return v === null || v === undefined ? undefined : Number(v);
}

function strArray(row: DbRow, key: string): string[] {
  const v = row[key];
  return Array.isArray(v) ? (v as string[]) : [];
}

function payloadObject(row: DbRow): Record<string, unknown> {
  const payload = row.payload;
  return payload && typeof payload === "object" && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)
    : {};
}

function jsonObject<T extends Record<string, unknown>>(row: DbRow, key: string): T {
  const value = row[key];
  return value && typeof value === "object" && !Array.isArray(value) ? (value as T) : ({} as T);
}

function dbRowToSnapshot(row: DbRow): BestBrokersSnapshot {
  return {
    id: str(row, "id"),
    capturedAt: str(row, "captured_at"),
    sourceUrl: str(row, "source_url"),
    targetScope: "cfd-brokers",
    sourceStatus: str(row, "source_status") as BestBrokersSnapshot["sourceStatus"],
    targetCount: num(row, "top_n"),
    brokerCount: num(row, "broker_count"),
    targets: [],
    notes: str(row, "notes"),
  };
}

function dbRowToTarget(row: DbRow): BrokerTarget {
  const payload = payloadObject(row);
  return {
    id: str(row, "id"),
    name: str(row, "name"),
    canonicalUrl: str(row, "canonical_url"),
    bestBrokersReviewUrl: str(row, "bestbrokers_review_url"),
    bestBrokersRank: num(row, "bestbrokers_rank"),
    previousRank: optionalNum(row, "previous_rank"),
    trustScore: optionalStr(row, "trust_score"),
    jurisdictions: strArray(row, "jurisdictions"),
    enabled: Boolean(row.enabled),
    scriptProfile: str(row, "script_profile"),
    auditStatus: (payload.auditStatus as TargetAuditStatus | undefined) ?? "pending",
    auditNotes: typeof payload.auditNotes === "string"
      ? payload.auditNotes
      : "Official URL, CFD license/regulator, and target entity require analyst confirmation before live automation.",
    sourceAttributes:
      payload.sourceAttributes && typeof payload.sourceAttributes === "object" && !Array.isArray(payload.sourceAttributes)
        ? (payload.sourceAttributes as BrokerSourceAttributes)
        : {},
    riskNotes: str(row, "risk_notes"),
    source: str(row, "source") as BrokerTarget["source"],
    sourceCapturedAt: str(row, "source_captured_at"),
  };
}

function dbRowToRun(row: DbRow): AutomationRun {
  return {
    id: str(row, "id"),
    brokerId: str(row, "broker_id"),
    brokerName: str(row, "broker_name"),
    startedAt: str(row, "started_at"),
    endedAt: optionalStr(row, "ended_at"),
    status: str(row, "status") as AutomationRun["status"],
    environment: str(row, "environment") as AutomationRun["environment"],
    operator: optionalStr(row, "operator"),
    summary: str(row, "summary"),
  };
}

function dbRowToStep(row: DbRow): FlowStep {
  return {
    id: str(row, "id"),
    runId: str(row, "run_id"),
    stage: str(row, "stage") as FlowStep["stage"],
    url: str(row, "url"),
    status: str(row, "status") as FlowStep["status"],
    startedAt: str(row, "started_at"),
    endedAt: optionalStr(row, "ended_at"),
    detectedLabels: strArray(row, "detected_labels"),
    notes: str(row, "notes"),
    sensitive: Boolean(row.sensitive),
  };
}

function dbRowToArtifact(row: DbRow): Artifact {
  return {
    id: str(row, "id"),
    runId: str(row, "run_id"),
    stepId: str(row, "step_id"),
    kind: str(row, "kind") as Artifact["kind"],
    privacy: str(row, "privacy") as Artifact["privacy"],
    uri: optionalStr(row, "uri"),
    skippedReason: optionalStr(row, "skipped_reason"),
    createdAt: str(row, "created_at"),
    retentionDays: num(row, "retention_days"),
  };
}

function dbRowToHumanTask(row: DbRow): HumanTask {
  return {
    id: str(row, "id"),
    runId: str(row, "run_id"),
    brokerId: str(row, "broker_id"),
    brokerName: str(row, "broker_name"),
    reason: str(row, "reason") as HumanTask["reason"],
    status: str(row, "status") as HumanTask["status"],
    browserSessionRef: str(row, "browser_session_ref"),
    instructions: str(row, "instructions"),
    createdAt: str(row, "created_at"),
    completedAt: optionalStr(row, "completed_at"),
    operator: optionalStr(row, "operator"),
    auditTrail: strArray(row, "audit_trail"),
  };
}

function dbRowToTestInboxEvidence(row: DbRow): TestInboxEvidence {
  return {
    id: str(row, "id"),
    humanTaskId: str(row, "human_task_id"),
    runId: str(row, "run_id"),
    brokerId: str(row, "broker_id"),
    brokerName: str(row, "broker_name"),
    subject: str(row, "subject"),
    code: optionalStr(row, "code"),
    links: strArray(row, "links"),
    redactedTextPreview: str(row, "redacted_text_preview"),
    operator: str(row, "operator"),
    createdAt: str(row, "created_at"),
    auditTrail: strArray(row, "audit_trail"),
  };
}

function dbRowToAssistedObservation(row: DbRow): AssistedObservation {
  return {
    id: str(row, "id"),
    humanTaskId: str(row, "human_task_id"),
    runId: str(row, "run_id"),
    brokerId: str(row, "broker_id"),
    brokerName: str(row, "broker_name"),
    stage: str(row, "stage") as AssistedObservation["stage"],
    url: str(row, "url"),
    snapshotJson: jsonObject(row, "snapshot_json"),
    sensitivity: str(row, "sensitivity") as AssistedObservation["sensitivity"],
    operator: str(row, "operator"),
    createdAt: str(row, "created_at"),
    auditTrail: strArray(row, "audit_trail"),
  };
}

function dbRowToBrowserSession(row: DbRow): BrowserSession {
  return {
    id: str(row, "id"),
    runId: str(row, "run_id"),
    humanTaskId: optionalStr(row, "human_task_id"),
    brokerId: str(row, "broker_id"),
    brokerName: str(row, "broker_name"),
    status: str(row, "status") as BrowserSession["status"],
    pausedStage: str(row, "paused_stage") as BrowserSession["pausedStage"],
    handoffUrl: str(row, "handoff_url"),
    storageStatePath: str(row, "storage_state_path"),
    contextPath: str(row, "context_path"),
    createdAt: str(row, "created_at"),
    updatedAt: str(row, "updated_at"),
    expiresAt: str(row, "expires_at"),
    lastKnownUrl: optionalStr(row, "last_known_url"),
    takeoverInstructions: str(row, "takeover_instructions"),
    auditTrail: strArray(row, "audit_trail"),
  };
}

function dbRowToChange(row: DbRow): ChangeRecord {
  return {
    id: str(row, "id"),
    brokerId: str(row, "broker_id"),
    brokerName: str(row, "broker_name"),
    baselineRunId: optionalStr(row, "baseline_run_id"),
    currentRunId: optionalStr(row, "current_run_id"),
    changedArea: str(row, "changed_area"),
    severity: str(row, "severity") as ChangeRecord["severity"],
    analystDecision: str(row, "analyst_decision") as ChangeRecord["analystDecision"],
    summary: str(row, "summary"),
    notes: optionalStr(row, "notes"),
    createdAt: str(row, "created_at"),
  };
}

function dbRowToRunBatch(row: DbRow): RunBatch {
  const payload = payloadObject(row);
  return {
    id: str(row, "id"),
    name: str(row, "name"),
    triggerType: str(row, "trigger_type") as RunBatch["triggerType"],
    status: str(row, "status") as RunBatch["status"],
    requestedBrokerIds: strArray(row, "requested_broker_ids"),
    startedAt: optionalStr(row, "started_at"),
    endedAt: optionalStr(row, "ended_at"),
    createdAt: str(row, "created_at"),
    createdBy: str(row, "created_by"),
    summary: str(row, "summary"),
    mode: (payload.mode as RunMode | undefined) ?? (str(row, "mode") as RunMode),
  };
}

function dbRowToRunQueueItem(row: DbRow): RunQueueItem {
  const payload = payloadObject(row);
  return {
    id: str(row, "id"),
    batchId: str(row, "batch_id"),
    brokerId: str(row, "broker_id"),
    brokerName: str(row, "broker_name"),
    runId: optionalStr(row, "run_id"),
    status: str(row, "status") as RunQueueItem["status"],
    priority: num(row, "priority"),
    attempts: num(row, "attempts"),
    nextRunAt: optionalStr(row, "next_run_at"),
    lastError: optionalStr(row, "last_error"),
    createdAt: str(row, "created_at"),
    updatedAt: str(row, "updated_at"),
    mode: (payload.mode as RunMode | undefined) ?? (str(row, "mode") as RunMode),
  };
}

function dbRowToRunnerWorkerExecution(row: DbRow): RunnerWorkerExecution {
  return {
    id: str(row, "id"),
    triggerType: str(row, "trigger_type") as RunnerWorkerExecution["triggerType"],
    status: str(row, "status") as RunnerWorkerExecution["status"],
    startedAt: str(row, "started_at"),
    endedAt: optionalStr(row, "ended_at"),
    selectedQueueItemIds: strArray(row, "selected_queue_item_ids"),
    summary: jsonObject<RunnerWorkerExecution["summary"]>(row, "summary_json"),
    error: optionalStr(row, "error"),
    operator: str(row, "operator"),
  };
}

function dbRowToSchedulerExecution(row: DbRow): SchedulerExecution {
  return {
    id: str(row, "id"),
    status: str(row, "status") as SchedulerExecution["status"],
    checkedAt: str(row, "checked_at"),
    scheduleCron: str(row, "schedule_cron"),
    dueAt: optionalStr(row, "due_at"),
    nextDueAt: optionalStr(row, "next_due_at"),
    batchId: optionalStr(row, "batch_id"),
    createdBy: str(row, "created_by"),
    summary: str(row, "summary"),
  };
}

function dbRowToSecurityAuditEvent(row: DbRow): SecurityAuditEvent {
  return {
    id: str(row, "id"),
    action: str(row, "action"),
    operator: str(row, "operator"),
    role: str(row, "role") as SecurityAuditEvent["role"],
    source: str(row, "source") as SecurityAuditEvent["source"],
    resourceType: str(row, "resource_type"),
    resourceId: str(row, "resource_id"),
    outcome: str(row, "outcome") as SecurityAuditEvent["outcome"],
    summary: str(row, "summary"),
    createdAt: str(row, "created_at"),
  };
}

function dbRowToResumeCheckpoint(row: DbRow): ResumeCheckpoint {
  return {
    id: str(row, "id"),
    runId: str(row, "run_id"),
    humanTaskId: str(row, "human_task_id"),
    brokerId: str(row, "broker_id"),
    brokerName: str(row, "broker_name"),
    resumeStage: str(row, "resume_stage") as FlowStage,
    status: str(row, "status") as ResumeCheckpoint["status"],
    browserSessionRef: str(row, "browser_session_ref"),
    operator: str(row, "operator"),
    createdAt: str(row, "created_at"),
    consumedAt: optionalStr(row, "consumed_at"),
    auditTrail: strArray(row, "audit_trail"),
  };
}

function dbRowToBusinessSnapshot(row: DbRow): StepBusinessSnapshot {
  return {
    id: str(row, "id"),
    runId: str(row, "run_id"),
    stepId: str(row, "step_id"),
    stage: str(row, "stage") as FlowStage,
    snapshotJson: jsonObject(row, "snapshot_json"),
    sensitivity: str(row, "sensitivity") as StepBusinessSnapshot["sensitivity"],
    comparableHash: str(row, "comparable_hash"),
    createdAt: str(row, "created_at"),
  };
}

function dbRowToBusinessDiff(row: DbRow): BusinessDiff {
  const beforeJson = row.before_json && typeof row.before_json === "object" && !Array.isArray(row.before_json)
    ? jsonObject(row, "before_json")
    : undefined;
  return {
    id: str(row, "id"),
    brokerId: str(row, "broker_id"),
    brokerName: str(row, "broker_name"),
    baselineRunId: optionalStr(row, "baseline_run_id"),
    currentRunId: str(row, "current_run_id"),
    stage: str(row, "stage") as FlowStage,
    category: str(row, "category") as BusinessDiff["category"],
    severity: str(row, "severity") as BusinessDiff["severity"],
    title: str(row, "title"),
    summary: str(row, "summary"),
    beforeJson,
    afterJson: jsonObject(row, "after_json"),
    evidenceArtifactIds: strArray(row, "evidence_artifact_ids"),
    decision: str(row, "decision") as BusinessDiff["decision"],
    notes: optionalStr(row, "notes"),
    createdAt: str(row, "created_at"),
  };
}

function dbRowToAutomationSettings(row: DbRow): AutomationSettings {
  return {
    id: "default",
    sourceUrl: str(row, "source_url"),
    defaultRunMode: str(row, "default_run_mode") as AutomationSettings["defaultRunMode"],
    scheduleEnabled: Boolean(row.schedule_enabled),
    scheduleCron: str(row, "schedule_cron"),
    artifactRetentionDays: num(row, "artifact_retention_days"),
    sensitiveArtifactPolicy: str(row, "sensitive_artifact_policy") as AutomationSettings["sensitiveArtifactPolicy"],
    testPersonaRef: str(row, "test_persona_ref"),
    credentialVaultRef: str(row, "credential_vault_ref"),
    updatedAt: str(row, "updated_at"),
    updatedBy: str(row, "updated_by"),
    auditTrail: strArray(row, "audit_trail"),
  };
}

function dbRowToVisualDiffDecision(row: DbRow): VisualDiffDecision {
  return {
    id: str(row, "id"),
    artifactId: str(row, "artifact_id"),
    brokerId: str(row, "broker_id"),
    brokerName: str(row, "broker_name"),
    stage: str(row, "stage") as FlowStage,
    decision: str(row, "decision") as VisualDiffDecision["decision"],
    operator: str(row, "operator"),
    notes: str(row, "notes"),
    createdAt: str(row, "created_at"),
    auditTrail: strArray(row, "audit_trail"),
  };
}

// ── Exported store functions ──

async function getSeededDb() {
  return waitForInitialSeed();
}

export async function getAutomationSettings(): Promise<AutomationSettings> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`select * from automation_settings where id = 'default'`;
    if (rows.length > 0) {
      return dbRowToAutomationSettings(rows[0]);
    }

    await upsertAutomationSettings(DEFAULT_AUTOMATION_SETTINGS);
    return DEFAULT_AUTOMATION_SETTINGS;
  } catch (err) {
    throw new Error(`getAutomationSettings failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function updateAutomationSettings(
  patch: AutomationSettingsPatch,
): Promise<AutomationSettings> {
  const current = await getAutomationSettings();
  const next = applyAutomationSettingsPatch(current, patch);
  await upsertAutomationSettings(next);
  return next;
}

export async function recordSecurityAuditEvent(event: SecurityAuditEvent): Promise<SecurityAuditEvent> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`
      insert into security_audit_events (
        id, action, operator, role, source, resource_type, resource_id,
        outcome, summary, created_at, payload
      ) values (
        ${event.id},
        ${event.action},
        ${event.operator},
        ${event.role},
        ${event.source},
        ${event.resourceType},
        ${event.resourceId},
        ${event.outcome},
        ${event.summary},
        ${event.createdAt},
        ${sql.json(event)}
      )
      returning *
    `;
    return dbRowToSecurityAuditEvent(rows[0]);
  } catch (err) {
    throw new Error(`recordSecurityAuditEvent failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listSecurityAuditEvents(limit = 20): Promise<SecurityAuditEvent[]> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`
      select * from security_audit_events
      order by created_at desc
      limit ${limit}
    `;
    return rows.map(dbRowToSecurityAuditEvent);
  } catch (err) {
    throw new Error(`listSecurityAuditEvents failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getSourceSnapshot(): Promise<BestBrokersSnapshot> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`
      select * from bestbrokers_snapshots order by captured_at desc limit 1
    `;
    if (rows.length === 0) {
      throw new Error("No source snapshot found in database");
    }
    const snapshot = dbRowToSnapshot(rows[0]);
    const targets = await sql`select * from broker_targets order by bestbrokers_rank`;
    snapshot.targets = targets.map(dbRowToTarget);
    return snapshot;
  } catch (err) {
    throw new Error(`getSourceSnapshot failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function replaceSourceSnapshot(snapshot: BestBrokersSnapshot): Promise<{ snapshot: BestBrokersSnapshot; changes: ChangeRecord[] }> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const previousRows = await sql`select * from broker_targets where source = 'bestbrokers' order by bestbrokers_rank`;
    const previousTargets = previousRows.map(dbRowToTarget);
    const sourceChanges = createSourceChangeRecords(previousTargets, snapshot);

    await sql.begin(async (trx) => {
      await trx`
        insert into bestbrokers_snapshots (
          id, captured_at, source_url, source_status, top_n, broker_count, notes, payload
        ) values (
          ${snapshot.id},
          ${snapshot.capturedAt},
          ${snapshot.sourceUrl},
          ${snapshot.sourceStatus},
          ${snapshot.targetCount},
          ${snapshot.brokerCount},
          ${snapshot.notes},
          ${trx.json(snapshot)}
        )
      `;
      const incomingIds = snapshot.targets.map((target) => target.id);
      for (const target of snapshot.targets) {
        await trx`
          insert into broker_targets (
            id, name, canonical_url, bestbrokers_review_url, bestbrokers_rank,
            previous_rank, trust_score, jurisdictions, enabled, script_profile,
            risk_notes, source, source_captured_at, payload
          ) values (
            ${target.id},
            ${target.name},
            ${target.canonicalUrl},
            ${target.bestBrokersReviewUrl},
            ${target.bestBrokersRank},
            ${target.previousRank ?? null},
            ${target.trustScore ?? null},
            ${trx.array(target.jurisdictions)},
            ${target.enabled},
            ${target.scriptProfile},
            ${target.riskNotes},
            ${target.source},
            ${target.sourceCapturedAt},
            ${trx.json(target)}
          )
          on conflict (id) do update set
            name = excluded.name,
            canonical_url = excluded.canonical_url,
            bestbrokers_review_url = excluded.bestbrokers_review_url,
            bestbrokers_rank = excluded.bestbrokers_rank,
            trust_score = excluded.trust_score,
            jurisdictions = excluded.jurisdictions,
            script_profile = excluded.script_profile,
            risk_notes = excluded.risk_notes,
            source = excluded.source,
            source_captured_at = excluded.source_captured_at,
            payload = excluded.payload || jsonb_build_object(
              'auditStatus', coalesce(broker_targets.payload->>'auditStatus', excluded.payload->>'auditStatus'),
              'auditNotes', coalesce(broker_targets.payload->>'auditNotes', excluded.payload->>'auditNotes')
            )
        `;
      }
      if (incomingIds.length > 0) {
        await trx`
          update broker_targets
          set enabled = false
          where source = 'bestbrokers'
            and id <> all(${trx.array(incomingIds)})
        `;
      }

      for (const change of sourceChanges) {
        await trx`
          insert into change_records (
            id, broker_id, broker_name, baseline_run_id, current_run_id,
            changed_area, severity, analyst_decision, summary, created_at, payload
          ) values (
            ${change.id},
            ${change.brokerId},
            ${change.brokerName},
            null,
            null,
            ${change.changedArea},
            ${change.severity},
            ${change.analystDecision},
            ${change.summary},
            ${change.createdAt},
            ${trx.json(change)}
          )
          on conflict (id) do nothing
        `;
      }
    });

    return { snapshot, changes: sourceChanges };
  } catch (err) {
    throw new Error(`replaceSourceSnapshot failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function refreshBestBrokersSource({
  targetLimit,
  createBatchOnChanges = false,
  mode,
  createdBy = "source-monitor",
}: {
  targetLimit?: number;
  createBatchOnChanges?: boolean;
  mode?: RunMode;
  createdBy?: string;
} = {}): Promise<{
  snapshot: BestBrokersSnapshot;
  changes: ChangeRecord[];
  batch?: RunBatch;
  queueItems?: RunQueueItem[];
  skippedBatchReason?: string;
}> {
  const snapshot = await fetchBestBrokersSnapshot(targetLimit);
  const result = await replaceSourceSnapshot(snapshot);

  if (!createBatchOnChanges) {
    return result;
  }

  if (snapshot.sourceStatus !== "live") {
    return {
      ...result,
      skippedBatchReason: "BestBrokers refresh used fallback seed; source-change batch was not created.",
    };
  }

  const settings = await getAutomationSettings();
  const batchInput = createSourceChangeBatchInput({
    changes: result.changes,
    snapshot,
    mode: mode ?? settings.defaultRunMode,
    createdBy,
  });

  if (!batchInput) {
    return {
      ...result,
      skippedBatchReason: "No runnable BestBrokers source changes detected.",
    };
  }

  const batchResult = await createRunBatch(batchInput);
  return {
    ...result,
    batch: batchResult.batch,
    queueItems: batchResult.queueItems,
  };
}

export async function listBrokerTargets(): Promise<BrokerTarget[]> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`select * from broker_targets order by bestbrokers_rank`;
    return rows.map(dbRowToTarget);
  } catch (err) {
    throw new Error(`listBrokerTargets failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function createRunBatch({
  name,
  brokerIds,
  mode = "mock",
  createdBy = "local-operator",
  triggerType = "manual",
}: {
  name?: string;
  brokerIds: string[];
  mode?: RunMode;
  createdBy?: string;
  triggerType?: RunBatch["triggerType"];
}): Promise<{ batch: RunBatch; queueItems: RunQueueItem[] }> {
  if (brokerIds.length === 0) {
    throw new Error("brokerIds is required");
  }

  const sql = await getSeededDb();
  const id = `batch-${Date.now()}`;
  const createdAt = new Date().toISOString();

  try {
    await ensureSchema(sql);
    const targetRows = await sql`
      select * from broker_targets
      where id in ${sql(brokerIds)}
      order by bestbrokers_rank
    `;
    const targets = targetRows.map(dbRowToTarget);
    const targetIds = new Set(targets.map((target) => target.id));
    const missing = brokerIds.filter((brokerId) => !targetIds.has(brokerId));
    if (missing.length > 0) {
      throw new Error(`Unknown broker target: ${missing.join(", ")}`);
    }

    const batch: RunBatch = {
      id,
      name: name || `Manual batch ${new Date(createdAt).toLocaleString("en-US")}`,
      triggerType,
      status: "queued",
      requestedBrokerIds: brokerIds,
      createdAt,
      createdBy,
      summary: `Queued ${brokerIds.length} broker target${brokerIds.length === 1 ? "" : "s"}.`,
      mode,
    };
    const queueItems: RunQueueItem[] = targets.map((target, index) => ({
      id: `queue-${id}-${target.id}`,
      batchId: id,
      brokerId: target.id,
      brokerName: target.name,
      status: "queued",
      priority: index + 1,
      attempts: 0,
      createdAt,
      updatedAt: createdAt,
      mode,
    }));

    await sql.begin(async (trx) => {
      await trx`
        insert into run_batches (
          id, name, trigger_type, status, requested_broker_ids,
          created_at, created_by, summary, mode, payload
        ) values (
          ${batch.id},
          ${batch.name},
          ${batch.triggerType},
          ${batch.status},
          ${trx.array(batch.requestedBrokerIds)},
          ${batch.createdAt},
          ${batch.createdBy},
          ${batch.summary},
          ${batch.mode},
          ${trx.json(batch)}
        )
      `;

      for (const item of queueItems) {
        await trx`
          insert into run_queue_items (
            id, batch_id, broker_id, broker_name, status, priority,
            attempts, created_at, updated_at, mode, payload
          ) values (
            ${item.id},
            ${item.batchId},
            ${item.brokerId},
            ${item.brokerName},
            ${item.status},
            ${item.priority},
            ${item.attempts},
            ${item.createdAt},
            ${item.updatedAt},
            ${item.mode},
            ${trx.json(item)}
          )
        `;
      }
    });

    return { batch, queueItems };
  } catch (err) {
    throw new Error(`createRunBatch failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listRunBatches(): Promise<Array<{ batch: RunBatch; queueItems: RunQueueItem[] }>> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const [batchRows, itemRows] = await Promise.all([
      sql`select * from run_batches order by created_at desc`,
      sql`select * from run_queue_items order by priority`,
    ]);
    const items = itemRows.map(dbRowToRunQueueItem);
    return batchRows.map((row) => {
      const batch = dbRowToRunBatch(row);
      return {
        batch,
        queueItems: items.filter((item) => item.batchId === batch.id),
      };
    });
  } catch (err) {
    throw new Error(`listRunBatches failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function startRunQueueItem(id: string): Promise<{ queueItem: RunQueueItem; run?: AutomationRun }> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const itemRows = await sql`select * from run_queue_items where id = ${id}`;
    if (itemRows.length === 0) {
      throw new Error("Run queue item not found");
    }
    const item = dbRowToRunQueueItem(itemRows[0]);
    const startedAt = new Date().toISOString();
    await sql`
      update run_queue_items
      set status = 'running', attempts = attempts + 1, updated_at = ${startedAt}, last_error = null
      where id = ${id}
    `;
    await sql`
      update run_batches
      set status = 'running', started_at = coalesce(started_at, ${startedAt}), payload = payload || jsonb_build_object('status', 'running')
      where id = ${item.batchId}
    `;

    try {
      const materialized = item.mode === "live-probe"
        ? await startLiveProbeRun(item.brokerId)
        : await startMockRun(item.brokerId);
      if (!materialized) {
        throw new Error("Unknown broker target");
      }

      const nextStatus = materialized.run.status === "completed"
        ? "completed"
        : materialized.run.status === "paused"
          ? "paused"
          : materialized.run.status === "failed"
            ? "failed"
            : "running";
      const runFailureRetryState = nextStatus === "failed"
        ? computeFailureRetryState({
          attemptsAfterFailure: item.attempts + 1,
          maxAttempts: runnerWorkerMaxAttempts,
        })
        : undefined;
      const updatedRows = await sql`
        update run_queue_items
        set
          run_id = ${materialized.run.id},
          status = ${nextStatus},
          next_run_at = ${runFailureRetryState?.nextRunAt ?? null},
          last_error = ${nextStatus === "failed" ? materialized.run.summary : null},
          updated_at = now(),
          payload = payload || ${sql.json({
            runId: materialized.run.id,
            status: nextStatus,
            ...(runFailureRetryState
              ? {
                lastError: materialized.run.summary,
                retryable: runFailureRetryState.retryable,
                nextRunAt: runFailureRetryState.nextRunAt,
                attempts: item.attempts + 1,
              }
              : {}),
          })}
        where id = ${id}
        returning *
      `;
      await refreshBatchStatus(item.batchId);

      return { queueItem: dbRowToRunQueueItem(updatedRows[0]), run: materialized.run };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const attemptsAfterFailure = item.attempts + 1;
      const retryState = computeFailureRetryState({
        attemptsAfterFailure,
        maxAttempts: runnerWorkerMaxAttempts,
      });
      const failedRows = await sql`
        update run_queue_items
        set
          status = 'failed',
          last_error = ${message},
          next_run_at = ${retryState.nextRunAt ?? null},
          updated_at = now(),
          payload = payload || ${sql.json({
            lastError: message,
            retryable: retryState.retryable,
            nextRunAt: retryState.nextRunAt,
            attempts: attemptsAfterFailure,
          })}
        where id = ${id}
        returning *
      `;
      await refreshBatchStatus(item.batchId);
      return { queueItem: dbRowToRunQueueItem(failedRows[0]) };
    }
  } catch (err) {
    throw new Error(`startRunQueueItem failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function startRunBatch(
  id: string,
): Promise<{ batch: RunBatch; queueItems: RunQueueItem[]; started: Array<{ queueItem: RunQueueItem; run?: AutomationRun }> }> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const batchRows = await sql`select * from run_batches where id = ${id}`;
    if (batchRows.length === 0) {
      throw new Error("Run batch not found");
    }

    const itemRows = await sql`
      select * from run_queue_items
      where batch_id = ${id}
      order by priority
    `;
    const startableItems = selectStartableQueueItems(itemRows.map(dbRowToRunQueueItem));
    const started = [];
    for (const item of startableItems) {
      started.push(await startRunQueueItem(item.id));
    }

    await refreshBatchStatus(id);
    const [updatedBatchRows, updatedItemRows] = await Promise.all([
      sql`select * from run_batches where id = ${id}`,
      sql`select * from run_queue_items where batch_id = ${id} order by priority`,
    ]);

    return {
      batch: dbRowToRunBatch(updatedBatchRows[0]),
      queueItems: updatedItemRows.map(dbRowToRunQueueItem),
      started,
    };
  } catch (err) {
    throw new Error(`startRunBatch failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function runDueQueueItems({
  limit = 3,
  now = new Date(),
  triggerType = "api",
  operator = "local-worker",
  recoverStaleRunning = true,
}: {
  limit?: number;
  now?: Date;
  triggerType?: RunnerWorkerExecutionTrigger;
  operator?: string;
  recoverStaleRunning?: boolean;
} = {}): Promise<{
  processedAt: string;
  selected: RunQueueItem[];
  recoveredStale: RunQueueItem[];
  results: RunnerWorkerResult[];
  summary: RunnerWorkerSummary;
  execution: RunnerWorkerExecution;
}> {
  const sql = await getSeededDb();
  const executionId = `runner-worker-execution-${randomUUID()}`;
  const emptySummary: RunnerWorkerSummary = {
    processed: 0,
    completed: 0,
    paused: 0,
    failed: 0,
    running: 0,
  };
  try {
    await ensureSchema(sql);
    await sql`
      insert into runner_worker_executions (
        id, trigger_type, status, started_at, selected_queue_item_ids,
        summary_json, operator, payload
      ) values (
        ${executionId},
        ${triggerType},
        'running',
        ${now.toISOString()},
        ${sql.array([])},
        ${sql.json(emptySummary)},
        ${operator},
        ${sql.json({ triggerType, operator, recoverStaleRunning })}
      )
    `;
    const recoveredStale = recoverStaleRunning
      ? await recoverStaleRunningQueueItems({ now, operator })
      : [];
    const rows = await sql`
      select *
      from run_queue_items
      where status in ('queued', 'failed')
      order by priority, created_at
    `;
    const selected = selectDueQueueItems({
      items: rows.map(dbRowToRunQueueItem),
      now,
      limit,
      maxAttempts: runnerWorkerMaxAttempts,
    });
    const results: RunnerWorkerResult[] = [];

    for (const item of selected) {
      results.push(await startRunQueueItem(item.id));
    }
    const summary = {
      ...summarizeRunnerWorkerRun(results),
      recoveredStale: recoveredStale.length,
    };
    const executionRows = await sql`
      update runner_worker_executions
      set
        status = 'completed',
        ended_at = now(),
        selected_queue_item_ids = ${sql.array(selected.map((item) => item.id))},
        summary_json = ${sql.json(summary)},
        payload = payload || ${sql.json({
          selectedQueueItemIds: selected.map((item) => item.id),
          recoveredStaleQueueItemIds: recoveredStale.map((item) => item.id),
          summary,
        })}
      where id = ${executionId}
      returning *
    `;

    return {
      processedAt: now.toISOString(),
      selected,
      recoveredStale,
      results,
      summary,
      execution: dbRowToRunnerWorkerExecution(executionRows[0]),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await sql`
      update runner_worker_executions
      set
        status = 'failed',
        ended_at = now(),
        error = ${message},
        payload = payload || ${sql.json({ error: message })}
      where id = ${executionId}
    `.catch(() => undefined);
    throw new Error(`runDueQueueItems failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function recoverStaleRunningQueueItems({
  limit = 20,
  now = new Date(),
  operator = "local-worker",
}: {
  limit?: number;
  now?: Date;
  operator?: string;
} = {}): Promise<RunQueueItem[]> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`
      select *
      from run_queue_items
      where status = 'running'
      order by updated_at
    `;
    const staleItems = selectStaleRunningQueueItems({
      items: rows.map(dbRowToRunQueueItem),
      now,
      staleRunningMs: runnerWorkerStaleMs,
      limit,
    });
    const recovered: RunQueueItem[] = [];

    for (const item of staleItems) {
      const plan = createStaleRunningRecoveryPlan({
        item,
        now,
        staleRunningMs: runnerWorkerStaleMs,
        maxAttempts: runnerWorkerMaxAttempts,
      });
      if (!plan) {
        continue;
      }

      const updatedRows = await sql`
        update run_queue_items
        set
          status = 'failed',
          next_run_at = ${plan.nextRunAt ?? null},
          last_error = ${plan.lastError},
          updated_at = ${plan.recoveredAt},
          payload = payload || ${sql.json({
            ...plan.payload,
            operator,
          })}
        where id = ${item.id} and status = 'running'
        returning *
      `;
      if (updatedRows.length > 0) {
        const recoveredItem = dbRowToRunQueueItem(updatedRows[0]);
        recovered.push(recoveredItem);
        await refreshBatchStatus(recoveredItem.batchId);
      }
    }

    return recovered;
  } catch (err) {
    throw new Error(`recoverStaleRunningQueueItems failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listRunnerWorkerExecutions(limit = 5): Promise<RunnerWorkerExecution[]> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`
      select * from runner_worker_executions
      order by started_at desc
      limit ${limit}
    `;
    return rows.map(dbRowToRunnerWorkerExecution);
  } catch (err) {
    throw new Error(`listRunnerWorkerExecutions failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function updateRunQueueItemGovernance(
  id: string,
  input: {
    action: RunQueueGovernanceAction;
    operator?: string;
    notes?: string;
  },
): Promise<RunQueueItem> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const itemRows = await sql`select * from run_queue_items where id = ${id}`;
    if (itemRows.length === 0) {
      throw new Error("Run queue item not found");
    }

    const item = dbRowToRunQueueItem(itemRows[0]);
    const operator = input.operator || "local-operator";
    const notes = input.notes || "";
    const audit = {
      action: input.action,
      operator,
      notes,
      at: new Date().toISOString(),
    };
    const rows = input.action === "requeue"
      ? await sql`
        update run_queue_items
        set
          status = 'queued',
          attempts = 0,
          next_run_at = null,
          last_error = null,
          updated_at = now(),
          payload = payload || ${sql.json({ governance: audit })}
        where id = ${id}
        returning *
      `
      : input.action === "retry-now"
        ? await sql`
          update run_queue_items
          set
            next_run_at = null,
            updated_at = now(),
            payload = payload || ${sql.json({ governance: audit })}
          where id = ${id} and status = 'failed'
          returning *
        `
        : await sql`
          update run_queue_items
          set
            status = 'cancelled',
            next_run_at = null,
            updated_at = now(),
            payload = payload || ${sql.json({ governance: audit })}
          where id = ${id}
          returning *
        `;

    if (rows.length === 0) {
      throw new Error(`Run queue item cannot be ${input.action}`);
    }

    await refreshBatchStatus(item.batchId);
    return dbRowToRunQueueItem(rows[0]);
  } catch (err) {
    throw new Error(`updateRunQueueItemGovernance failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getRunnerWorkerHealth({
  now = new Date(),
}: {
  now?: Date;
} = {}): Promise<RunnerWorkerHealth> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`select * from run_queue_items order by priority, created_at`;
    return buildRunnerWorkerHealth({
      items: rows.map(dbRowToRunQueueItem),
      now,
      maxAttempts: runnerWorkerMaxAttempts,
      staleRunningMs: runnerWorkerStaleMs,
    });
  } catch (err) {
    throw new Error(`getRunnerWorkerHealth failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function createScheduledRunBatch(): Promise<{
  skipped: boolean;
  reason?: string;
  scheduleCron?: string;
  dueAt?: string;
  nextDueAt?: string;
  batch?: RunBatch;
  queueItems?: RunQueueItem[];
  execution?: SchedulerExecution;
}> {
  return createScheduledRunBatchWithOptions();
}

export async function createScheduledRunBatchWithOptions({
  force = false,
  now = new Date(),
  createdBy = "scheduler",
}: {
  force?: boolean;
  now?: Date;
  createdBy?: string;
} = {}): Promise<{
  skipped: boolean;
  reason?: string;
  scheduleCron?: string;
  dueAt?: string;
  nextDueAt?: string;
  batch?: RunBatch;
  queueItems?: RunQueueItem[];
  execution?: SchedulerExecution;
}> {
  const sql = await getSeededDb();
  const [settings, targets] = await Promise.all([
    getAutomationSettings(),
    listBrokerTargets(),
  ]);
  await ensureSchema(sql);
  const latestScheduledBatchRows = await sql`
    select created_at from run_batches
    where trigger_type = 'scheduled'
    order by created_at desc
    limit 1
  `;
  const enabledBrokerIds = targets
    .filter((target) => target.enabled)
    .map((target) => target.id);
  const decision = createScheduledBatchDecision({
    settings,
    brokerIds: enabledBrokerIds,
    lastScheduledBatchAt: optionalStr(latestScheduledBatchRows[0] ?? {}, "created_at"),
    now,
    force,
    createdBy,
  });

  if (decision.action === "skip") {
    const execution = await recordSchedulerExecution({
      status: decision.status,
      checkedAt: now.toISOString(),
      scheduleCron: decision.scheduleCron,
      dueAt: decision.dueAt,
      nextDueAt: decision.nextDueAt,
      createdBy,
      summary: decision.reason,
      payload: { force, brokerIds: enabledBrokerIds },
    });
    return {
      skipped: true,
      reason: decision.reason,
      scheduleCron: decision.scheduleCron,
      dueAt: decision.dueAt,
      nextDueAt: decision.nextDueAt,
      execution,
    };
  }

  try {
    const result = await createRunBatch(decision.input);
    const execution = await recordSchedulerExecution({
      status: "created",
      checkedAt: now.toISOString(),
      scheduleCron: decision.scheduleCron,
      dueAt: decision.dueAt,
      nextDueAt: decision.nextDueAt,
      batchId: result.batch.id,
      createdBy,
      summary: `Created scheduled batch ${result.batch.id} with ${result.queueItems.length} queue items.`,
      payload: { force, brokerIds: enabledBrokerIds },
    });
    return {
      skipped: false,
      scheduleCron: decision.scheduleCron,
      dueAt: decision.dueAt,
      nextDueAt: decision.nextDueAt,
      batch: result.batch,
      queueItems: result.queueItems,
      execution,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const execution = await recordSchedulerExecution({
      status: "failed",
      checkedAt: now.toISOString(),
      scheduleCron: decision.scheduleCron,
      dueAt: decision.dueAt,
      nextDueAt: decision.nextDueAt,
      createdBy,
      summary: message,
      payload: { force, brokerIds: enabledBrokerIds, error: message },
    });
    return {
      skipped: true,
      reason: message,
      scheduleCron: decision.scheduleCron,
      dueAt: decision.dueAt,
      nextDueAt: decision.nextDueAt,
      execution,
    };
  }
}

export async function listSchedulerExecutions(limit = 5): Promise<SchedulerExecution[]> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`
      select * from scheduler_executions
      order by checked_at desc
      limit ${limit}
    `;
    return rows.map(dbRowToSchedulerExecution);
  } catch (err) {
    throw new Error(`listSchedulerExecutions failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function recordSchedulerExecution(input: {
  status: SchedulerExecution["status"];
  checkedAt: string;
  scheduleCron: string;
  dueAt?: string;
  nextDueAt?: string;
  batchId?: string;
  createdBy: string;
  summary: string;
  payload: {
    force: boolean;
    brokerIds: string[];
    error?: string;
  };
}) {
  const sql = await getSeededDb();
  await ensureSchema(sql);
  const rows = await sql`
    insert into scheduler_executions (
      id, status, checked_at, schedule_cron, due_at, next_due_at,
      batch_id, created_by, summary, payload
    ) values (
      ${`scheduler-execution-${randomUUID()}`},
      ${input.status},
      ${input.checkedAt},
      ${input.scheduleCron},
      ${input.dueAt ?? null},
      ${input.nextDueAt ?? null},
      ${input.batchId ?? null},
      ${input.createdBy},
      ${input.summary},
      ${sql.json(input.payload)}
    )
    returning *
  `;
  return {
    ...dbRowToSchedulerExecution(rows[0]),
  };
}

export async function updateBrokerTargetAudit(
  id: string,
  patch: {
    enabled?: boolean;
    canonicalUrl?: string;
    jurisdictions?: string[];
    auditStatus?: TargetAuditStatus;
    auditNotes?: string;
    riskNotes?: string;
  },
): Promise<BrokerTarget | undefined> {
  const sql = getDb();
  try {
    const existingRows = await sql`select * from broker_targets where id = ${id}`;
    if (existingRows.length === 0) {
      return undefined;
    }

    const existing = dbRowToTarget(existingRows[0]);
    const next: BrokerTarget = {
      ...existing,
      enabled: patch.enabled ?? existing.enabled,
      canonicalUrl: patch.canonicalUrl ?? existing.canonicalUrl,
      jurisdictions: patch.jurisdictions ?? existing.jurisdictions,
      auditStatus: patch.auditStatus ?? existing.auditStatus,
      auditNotes: patch.auditNotes ?? existing.auditNotes,
      riskNotes: patch.riskNotes ?? existing.riskNotes,
    };
    next.sourceAttributes = {
      ...next.sourceAttributes,
      regulators: next.jurisdictions,
    };

    const rows = await sql`
      update broker_targets
      set
        canonical_url = ${next.canonicalUrl},
        jurisdictions = ${sql.array(next.jurisdictions)},
        enabled = ${next.enabled},
        risk_notes = ${next.riskNotes},
        payload = ${sql.json(next)}
      where id = ${id}
      returning *
    `;

    return dbRowToTarget(rows[0]);
  } catch (err) {
    throw new Error(`updateBrokerTargetAudit failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listRuns(): Promise<AutomationRun[]> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`select * from automation_runs order by started_at desc`;
    return rows.map(dbRowToRun);
  } catch (err) {
    throw new Error(`listRuns failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getRunDetail(
  id: string,
): Promise<RunDetail | undefined> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const runRows = await sql`select * from automation_runs where id = ${id}`;
    if (runRows.length === 0) {
      return undefined;
    }
    const run = dbRowToRun(runRows[0]);
    const [steps, artifacts, humanTasks, inboxEvidence, assistedObservations, browserSessions, resumeCheckpoints, businessSnapshots, businessDiffs, changes, visualDiffDecisions] = await Promise.all([
      sql`select * from flow_steps where run_id = ${id} order by started_at`,
      sql`select * from artifacts where run_id = ${id} order by created_at`,
      sql`select * from human_tasks where run_id = ${id} order by created_at desc`,
      sql`select * from test_inbox_evidence where run_id = ${id} order by created_at desc`,
      sql`select * from assisted_observations where run_id = ${id} order by created_at desc`,
      sql`select * from browser_sessions where run_id = ${id} order by created_at desc`,
      sql`select * from resume_checkpoints where run_id = ${id} order by created_at desc`,
      sql`select * from step_business_snapshots where run_id = ${id} order by created_at`,
      sql`select * from business_diffs where current_run_id = ${id} order by created_at desc`,
      sql`select * from change_records where current_run_id = ${id} order by created_at desc`,
      sql`select * from visual_diff_decisions where artifact_id in (select id from artifacts where run_id = ${id} and kind = 'visual-diff') order by created_at desc`,
    ]);
    const artifactList = artifacts.map(dbRowToArtifact);
    const taskList = attachEvidenceToHumanTasks(
      humanTasks.map(dbRowToHumanTask),
      inboxEvidence.map(dbRowToTestInboxEvidence),
      assistedObservations.map(dbRowToAssistedObservation),
    );
    const changeList = changes.map(dbRowToChange);
    return {
      run,
      steps: steps.map(dbRowToStep),
      artifacts: artifactList,
      humanTasks: taskList,
      browserSessions: browserSessions.map(dbRowToBrowserSession),
      resumeCheckpoints: resumeCheckpoints.map(dbRowToResumeCheckpoint),
      businessSnapshots: businessSnapshots.map(dbRowToBusinessSnapshot),
      businessDiffs: businessDiffs.map(dbRowToBusinessDiff),
      visualDiffs: createVisualDiffSummaries(
        artifactList,
        changeList,
        visualDiffDecisions.map(dbRowToVisualDiffDecision),
      ),
    };
  } catch (err) {
    throw new Error(`getRunDetail failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getArtifactById(id: string): Promise<Artifact | undefined> {
  const sql = getDb();
  try {
    const rows = await sql`select * from artifacts where id = ${id}`;
    return rows.length > 0 ? dbRowToArtifact(rows[0]) : undefined;
  } catch (err) {
    throw new Error(`getArtifactById failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function updateVisualDiffDecision(input: {
  artifactId: string;
  decision: VisualDiffDecisionStatus;
  operator?: string;
  notes?: string;
}): Promise<VisualDiffDecision> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const artifactRows = await sql`select * from artifacts where id = ${input.artifactId} and kind = 'visual-diff'`;
    if (artifactRows.length === 0) {
      throw new Error(`Visual diff artifact not found: ${input.artifactId}`);
    }

    const artifact = dbRowToArtifact(artifactRows[0]);
    const [stepRows, runRows] = await Promise.all([
      sql`select * from flow_steps where id = ${artifact.stepId}`,
      sql`select * from automation_runs where id = ${artifact.runId}`,
    ]);
    if (stepRows.length === 0) {
      throw new Error(`Flow step not found for visual diff artifact: ${input.artifactId}`);
    }
    if (runRows.length === 0) {
      throw new Error(`Run not found for visual diff artifact: ${input.artifactId}`);
    }

    const step = dbRowToStep(stepRows[0]);
    const run = dbRowToRun(runRows[0]);
    const decision = createVisualDiffDecision({
      artifactId: artifact.id,
      brokerId: run.brokerId,
      brokerName: run.brokerName,
      stage: step.stage,
      decision: input.decision,
      operator: input.operator ?? "local-operator",
      notes: input.notes ?? "",
    });

    const rows = await sql`
      insert into visual_diff_decisions (
        id, artifact_id, broker_id, broker_name, stage, decision,
        operator, notes, created_at, audit_trail, payload
      ) values (
        ${decision.id},
        ${decision.artifactId},
        ${decision.brokerId},
        ${decision.brokerName},
        ${decision.stage},
        ${decision.decision},
        ${decision.operator},
        ${decision.notes},
        ${decision.createdAt},
        ${sql.array(decision.auditTrail)},
        ${sql.json(decision)}
      )
      returning *
    `;

    return dbRowToVisualDiffDecision(rows[0]);
  } catch (err) {
    throw new Error(`updateVisualDiffDecision failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function cleanupExpiredArtifacts(
  now = new Date(),
): Promise<ArtifactRetentionCleanupResult> {
  const sql = getDb();
  const settings = await getAutomationSettings();
  const result = createEmptyArtifactRetentionCleanupResult();

  try {
    await ensureSchema(sql);
    const rows = await sql`select * from artifacts order by created_at`;
    const artifacts = rows.map(dbRowToArtifact);
    result.scanned = artifacts.length;

    for (const artifact of artifacts) {
      if (artifact.privacy === "skipped-sensitive") {
        result.skippedSensitiveMetadata += 1;
      }

      if (!shouldExpireArtifact(artifact, settings.artifactRetentionDays, now)) {
        continue;
      }

      result.expired += 1;
      const deleteResult = await deleteArtifactObject(artifact);
      if (deleteResult === "deleted") {
        result.filesDeleted += 1;
      } else {
        result.filesMissing += 1;
      }

      const skippedReason = `Expired by artifact retention policy after ${settings.artifactRetentionDays} days.`;
      await sql`
        update artifacts
        set
          uri = null,
          skipped_reason = ${skippedReason},
          payload = payload || ${sql.json({
            uri: null,
            skippedReason,
            retentionCleanupAt: now.toISOString(),
          })}
        where id = ${artifact.id}
      `;
      result.artifactsMarkedExpired += 1;
    }

    return result;
  } catch (err) {
    throw new Error(`cleanupExpiredArtifacts failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listHumanTasks(): Promise<HumanTaskWithEvidence[]> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const [taskRows, evidenceRows, observationRows] = await Promise.all([
      sql`select * from human_tasks order by created_at desc`,
      sql`select * from test_inbox_evidence order by created_at desc`,
      sql`select * from assisted_observations order by created_at desc`,
    ]);
    return attachEvidenceToHumanTasks(
      taskRows.map(dbRowToHumanTask),
      evidenceRows.map(dbRowToTestInboxEvidence),
      observationRows.map(dbRowToAssistedObservation),
    );
  } catch (err) {
    throw new Error(`listHumanTasks failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listBrowserSessions(): Promise<BrowserSession[]> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`select * from browser_sessions order by created_at desc`;
    return rows.map(dbRowToBrowserSession);
  } catch (err) {
    throw new Error(`listBrowserSessions failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listTestInboxEvidenceForTask(
  humanTaskId: string,
): Promise<TestInboxEvidence[]> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`
      select *
      from test_inbox_evidence
      where human_task_id = ${humanTaskId}
      order by created_at desc
    `;
    return rows.map(dbRowToTestInboxEvidence);
  } catch (err) {
    throw new Error(`listTestInboxEvidenceForTask failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function attachTestInboxEvidence(
  humanTaskId: string,
  input: {
    message: TestInboxMessage;
    operator?: string;
  },
): Promise<TestInboxEvidence | undefined> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`select * from human_tasks where id = ${humanTaskId}`;
    if (rows.length === 0) {
      return undefined;
    }

    const task = dbRowToHumanTask(rows[0]);
    const evidence = createTestInboxEvidence({
      task,
      message: input.message,
      operator: input.operator,
    });

    const insertedRows = await sql`
      insert into test_inbox_evidence (
        id, human_task_id, run_id, broker_id, broker_name, subject,
        code, links, redacted_text_preview, operator, created_at,
        audit_trail, payload
      ) values (
        ${evidence.id},
        ${evidence.humanTaskId},
        ${evidence.runId},
        ${evidence.brokerId},
        ${evidence.brokerName},
        ${evidence.subject},
        ${evidence.code ?? null},
        ${sql.array(evidence.links)},
        ${evidence.redactedTextPreview},
        ${evidence.operator},
        ${evidence.createdAt},
        ${sql.array(evidence.auditTrail)},
        ${sql.json(evidence)}
      )
      returning *
    `;

    await sql`
      update human_tasks
      set audit_trail = array_append(audit_trail, ${`Attached test inbox evidence ${evidence.id} by ${evidence.operator}.`})
      where id = ${humanTaskId}
    `;

    return dbRowToTestInboxEvidence(insertedRows[0]);
  } catch (err) {
    throw new Error(`attachTestInboxEvidence failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export type TestInboxImportResult =
  | { status: "imported"; evidence: TestInboxEvidence }
  | { status: "task-not-found" }
  | { status: "no-source"; sourcePath?: string }
  | { status: "no-match"; sourcePath: string };

export type TestInboxOpenTaskImportResult =
  | { status: "no-source"; sourcePath?: string }
  | {
      status: "completed";
      sourcePath: string;
      scannedTasks: number;
      imported: TestInboxEvidence[];
      skipped: Array<{
        humanTaskId: string;
        brokerId: string;
        brokerName: string;
        status: "already-has-evidence" | "not-open-email-task" | "no-match" | "attach-failed";
      }>;
    };

export async function importTestInboxEvidenceForTask(
  humanTaskId: string,
  input: {
    operator?: string;
    sourcePath?: string;
  } = {},
): Promise<TestInboxImportResult> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const taskRows = await sql`select * from human_tasks where id = ${humanTaskId}`;
    if (taskRows.length === 0) {
      return { status: "task-not-found" };
    }

    const sourcePath = input.sourcePath || process.env.TEST_INBOX_JSONL;
    if (!sourcePath) {
      return { status: "no-source" };
    }

    const task = dbRowToHumanTask(taskRows[0]);
    const messages = parseTestInboxJsonl(await fs.readFile(sourcePath, "utf8"));
    const message = selectMessageForEmailTask(task, messages);
    if (!message) {
      return { status: "no-match", sourcePath };
    }

    const evidence = await attachTestInboxEvidence(humanTaskId, {
      operator: input.operator,
      message,
    });
    if (!evidence) {
      return { status: "task-not-found" };
    }

    return { status: "imported", evidence };
  } catch (err) {
    throw new Error(`importTestInboxEvidenceForTask failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function importTestInboxEvidenceForOpenEmailTasks(
  input: {
    operator?: string;
    sourcePath?: string;
  } = {},
): Promise<TestInboxOpenTaskImportResult> {
  const sourcePath = input.sourcePath || process.env.TEST_INBOX_JSONL;
  if (!sourcePath) {
    return { status: "no-source" };
  }

  try {
    const tasks = await listHumanTasks();
    const messages = parseTestInboxJsonl(await fs.readFile(sourcePath, "utf8"));
    const plan = createOpenEmailTaskImportPlan(tasks, messages);
    const imported: TestInboxEvidence[] = [];
    const skipped: Extract<TestInboxOpenTaskImportResult, { status: "completed" }>["skipped"] = [];

    for (const item of plan) {
      if (item.status !== "matched") {
        skipped.push({
          humanTaskId: item.humanTaskId,
          brokerId: item.brokerId,
          brokerName: item.brokerName,
          status: item.status,
        });
        continue;
      }

      const evidence = await attachTestInboxEvidence(item.humanTaskId, {
        operator: input.operator,
        message: item.message,
      });
      if (evidence) {
        imported.push(evidence);
      } else {
        skipped.push({
          humanTaskId: item.humanTaskId,
          brokerId: item.brokerId,
          brokerName: item.brokerName,
          status: "attach-failed",
        });
      }
    }

    return {
      status: "completed",
      sourcePath,
      scannedTasks: plan.length,
      imported,
      skipped,
    };
  } catch (err) {
    throw new Error(`importTestInboxEvidenceForOpenEmailTasks failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function attachAssistedObservation(
  humanTaskId: string,
  input: Omit<AssistedObservationInput, "humanTaskId" | "runId" | "brokerId" | "brokerName">,
): Promise<AssistedObservation | undefined> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const taskRows = await sql`select * from human_tasks where id = ${humanTaskId}`;
    if (taskRows.length === 0) {
      return undefined;
    }

    const task = dbRowToHumanTask(taskRows[0]);
    const observation = createAssistedObservation({
      ...input,
      humanTaskId,
      runId: task.runId,
      brokerId: task.brokerId,
      brokerName: task.brokerName,
    });
    const step: FlowStep = {
      id: `${observation.id}-step`,
      runId: observation.runId,
      stage: observation.stage,
      url: observation.url,
      status: observation.snapshotJson.manualBlockerReason ? "paused" : "passed",
      startedAt: observation.createdAt,
      endedAt: observation.createdAt,
      detectedLabels: ["assisted-observation", `operator:${observation.operator}`, ...observation.detectedLabels],
      notes: observation.snapshotJson.operatorNotes ?? observation.snapshotJson.manualBlockerReason ?? "Assisted observation captured.",
      sensitive: observation.sensitivity !== "non-sensitive",
    };
    const snapshot = createSnapshotForStep(step, observation.snapshotJson);

    const rows = await sql.begin(async (trx) => {
      await trx`
        insert into flow_steps (
          id, run_id, stage, url, status, started_at, ended_at,
          detected_labels, notes, sensitive, payload
        ) values (
          ${step.id},
          ${step.runId},
          ${step.stage},
          ${step.url},
          ${step.status},
          ${step.startedAt},
          ${step.endedAt ?? null},
          ${trx.array(step.detectedLabels)},
          ${step.notes},
          ${step.sensitive},
          ${trx.json({ assistedObservationId: observation.id })}
        )
      `;
      await trx`
        insert into step_business_snapshots (
          id, run_id, step_id, stage, snapshot_json, sensitivity,
          comparable_hash, created_at, payload
        ) values (
          ${snapshot.id},
          ${snapshot.runId},
          ${snapshot.stepId},
          ${snapshot.stage},
          ${trx.json(snapshot.snapshotJson)},
          ${snapshot.sensitivity},
          ${snapshot.comparableHash},
          ${snapshot.createdAt},
          ${trx.json({ ...snapshot, assistedObservationId: observation.id })}
        )
        on conflict (id) do update set
          snapshot_json = excluded.snapshot_json,
          sensitivity = excluded.sensitivity,
          comparable_hash = excluded.comparable_hash,
          payload = excluded.payload
      `;
      const insertedRows = await trx`
        insert into assisted_observations (
          id, human_task_id, run_id, broker_id, broker_name, stage, url,
          snapshot_json, sensitivity, operator, created_at, audit_trail, payload
        ) values (
          ${observation.id},
          ${observation.humanTaskId},
          ${observation.runId},
          ${observation.brokerId},
          ${observation.brokerName},
          ${observation.stage},
          ${observation.url},
          ${trx.json(observation.snapshotJson)},
          ${observation.sensitivity},
          ${observation.operator},
          ${observation.createdAt},
          ${trx.array(observation.auditTrail)},
          ${trx.json(observation)}
        )
        returning *
      `;
      await trx`
        update human_tasks
        set audit_trail = array_append(audit_trail, ${`Captured assisted observation ${observation.id} at ${observation.stage} by ${observation.operator}.`})
        where id = ${humanTaskId}
      `;
      await trx`
        update browser_sessions
        set
          last_known_url = ${observation.url},
          updated_at = now(),
          audit_trail = array_append(audit_trail, ${`Assisted observation captured for ${observation.stage}.`})
        where id = ${task.browserSessionRef}
      `;
      return insertedRows;
    });

    await persistBusinessDiffsFromStoredSnapshotsForRun(observation.runId);

    return dbRowToAssistedObservation(rows[0]);
  } catch (err) {
    throw new Error(`attachAssistedObservation failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getBrowserSession(id: string): Promise<BrowserSession | undefined> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`select * from browser_sessions where id = ${id}`;
    return rows.length > 0 ? dbRowToBrowserSession(rows[0]) : undefined;
  } catch (err) {
    throw new Error(`getBrowserSession failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function markBrowserSessionOpened(
  result: BrowserSessionOpenResult,
): Promise<BrowserSession | undefined> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`
      update browser_sessions
      set
        status = ${result.status},
        updated_at = now(),
        last_known_url = ${result.currentUrl ?? result.handoffUrl},
        audit_trail = array_append(audit_trail, ${result.auditMessage})
      where id = ${result.sessionId}
      returning *
    `;
    return rows.length > 0 ? dbRowToBrowserSession(rows[0]) : undefined;
  } catch (err) {
    throw new Error(`markBrowserSessionOpened failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function markBrowserSessionExpired(
  sessionId: string,
  auditMessage: string,
): Promise<BrowserSession | undefined> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`
      update browser_sessions
      set
        status = 'expired',
        updated_at = now(),
        audit_trail = array_append(audit_trail, ${auditMessage})
      where id = ${sessionId}
      returning *
    `;
    return rows.length > 0 ? dbRowToBrowserSession(rows[0]) : undefined;
  } catch (err) {
    throw new Error(`markBrowserSessionExpired failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function markBrowserSessionTakeoverClosed(
  sessionId: string,
  result: BrowserSessionCloseResult,
): Promise<BrowserSession | undefined> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`
      update browser_sessions
      set
        status = ${result.status},
        updated_at = now(),
        last_known_url = coalesce(${result.currentUrl ?? null}, last_known_url),
        audit_trail = array_append(audit_trail, ${result.auditMessage})
      where id = ${sessionId}
      returning *
    `;
    return rows.length > 0 ? dbRowToBrowserSession(rows[0]) : undefined;
  } catch (err) {
    throw new Error(`markBrowserSessionTakeoverClosed failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listResumeCheckpoints(): Promise<ResumeCheckpoint[]> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`select * from resume_checkpoints order by created_at desc`;
    return rows.map(dbRowToResumeCheckpoint);
  } catch (err) {
    throw new Error(`listResumeCheckpoints failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function completeHumanTask(
  id: string,
  operator = "local-operator",
  notes?: string,
): Promise<{ humanTask: HumanTask; resumeCheckpoint: ResumeCheckpoint } | undefined> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const existing = await sql`select * from human_tasks where id = ${id}`;
    if (existing.length === 0) {
      return undefined;
    }
    const task = dbRowToHumanTask(existing[0]);
    if (!canCreateResumeCheckpointForTask(task)) {
      const checkpointRows = await sql`
        select * from resume_checkpoints
        where human_task_id = ${task.id}
        order by created_at desc
        limit 1
      `;
      if (checkpointRows.length > 0) {
        return {
          humanTask: task,
          resumeCheckpoint: dbRowToResumeCheckpoint(checkpointRows[0]),
        };
      }
      throw new Error(`Human task ${id} is ${task.status} and cannot create a resume checkpoint`);
    }
    const auditTrail = [
      ...task.auditTrail,
      `Completed by ${operator}. Runner may resume from the same browser session.`,
      ...(notes ? [`Operator notes: ${notes}`] : []),
    ];
    const checkpointId = `resume-${task.runId}-${Date.now()}`;

    const result = await sql.begin(async (trx) => {
      const rows = await trx`
        update human_tasks
        set
          status = 'completed',
          completed_at = now(),
          operator = ${operator},
          audit_trail = ${trx.array(auditTrail)}
        where id = ${id}
        returning *
      `;
      const humanTask = dbRowToHumanTask(rows[0]);
      const checkpoint: ResumeCheckpoint = {
        id: checkpointId,
        runId: task.runId,
        humanTaskId: task.id,
        brokerId: task.brokerId,
        brokerName: task.brokerName,
        resumeStage: resumeStageForTask(task),
        status: "pending",
        browserSessionRef: task.browserSessionRef,
        operator,
        createdAt: new Date().toISOString(),
        auditTrail: [
          `Created after ${task.reason} task was completed by ${operator}.`,
          ...(notes ? [`Operator notes: ${notes}`] : []),
        ],
      };
      const checkpointRows = await trx`
        insert into resume_checkpoints (
          id, run_id, human_task_id, broker_id, broker_name, resume_stage,
          status, browser_session_ref, operator, created_at, audit_trail, payload
        ) values (
          ${checkpoint.id},
          ${checkpoint.runId},
          ${checkpoint.humanTaskId},
          ${checkpoint.brokerId},
          ${checkpoint.brokerName},
          ${checkpoint.resumeStage},
          ${checkpoint.status},
          ${checkpoint.browserSessionRef},
          ${checkpoint.operator},
          ${checkpoint.createdAt},
          ${trx.array(checkpoint.auditTrail)},
          ${trx.json(checkpoint)}
        )
        returning *
      `;
      await trx`
        update browser_sessions
        set
          status = 'operator-active',
          updated_at = now(),
          audit_trail = array_append(audit_trail, ${`Human task completed by ${operator}; session ready for resume checkpoint ${checkpoint.id}.`})
        where id = ${task.browserSessionRef}
      `;

      return {
        humanTask,
        resumeCheckpoint: dbRowToResumeCheckpoint(checkpointRows[0]),
      };
    });
    return result;
  } catch (err) {
    throw new Error(`completeHumanTask failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listChanges(): Promise<ChangeRecord[]> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`select * from change_records order by created_at desc`;
    return rows.map(dbRowToChange);
  } catch (err) {
    throw new Error(`listChanges failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function updateChangeRecordDecision(
  id: string,
  patch: { decision: ChangeRecord["analystDecision"]; notes?: string },
): Promise<ChangeRecord | undefined> {
  const sql = getDb();
  const decisionPatch = applyChangeRecordDecision(patch);
  try {
    await ensureSchema(sql);
    const rows = await sql`
      update change_records
      set
        analyst_decision = ${decisionPatch.analystDecision},
        notes = ${decisionPatch.notes ?? null},
        payload = payload || ${sql.json(decisionPatch)}
      where id = ${id}
      returning *
    `;
    return rows.length > 0 ? dbRowToChange(rows[0]) : undefined;
  } catch (err) {
    throw new Error(`updateChangeRecordDecision failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listBusinessDiffs(): Promise<BusinessDiff[]> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`select * from business_diffs order by created_at desc`;
    return rows.map(dbRowToBusinessDiff);
  } catch (err) {
    throw new Error(`listBusinessDiffs failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function updateBusinessDiffDecision(
  id: string,
  patch: { decision: BusinessDiff["decision"]; notes?: string },
): Promise<BusinessDiff | undefined> {
  const sql = getDb();
  try {
    const rows = await sql`
      update business_diffs
      set decision = ${patch.decision}, notes = ${patch.notes ?? null}, payload = payload || ${sql.json(patch)}
      where id = ${id}
      returning *
    `;
    return rows.length > 0 ? dbRowToBusinessDiff(rows[0]) : undefined;
  } catch (err) {
    throw new Error(`updateBusinessDiffDecision failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getBrokerBusinessProfile(id: string): Promise<{
  broker: BrokerTarget;
  latestRun?: AutomationRun;
  baselineRun?: AutomationRun;
  businessSnapshots: StepBusinessSnapshot[];
  businessDiffs: BusinessDiff[];
  visualDiffs: VisualDiffSummary[];
  deepFlowCoverage: BrokerDeepFlowCoverage;
  deepFlowEvidence: BrokerDeepFlowEvidence[];
  openHumanTasks: HumanTask[];
} | undefined> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const targetRows = await sql`select * from broker_targets where id = ${id}`;
    if (targetRows.length === 0) {
      return undefined;
    }
    const broker = dbRowToTarget(targetRows[0]);
    const runRows = await sql`
      select * from automation_runs
      where broker_id = ${id}
      order by started_at desc
    `;
    const runs = runRows.map(dbRowToRun);
    const latestRun = runs[0];
    const baselineRun = runs.find((run) => run.id !== latestRun?.id && run.status === "completed");
    const [snapshotRows, diffRows, taskRows, artifactRows, evidenceArtifactRows, changeRows, decisionRows, stepRows] = await Promise.all([
      latestRun
        ? sql`select * from step_business_snapshots where run_id = ${latestRun.id} order by created_at`
        : Promise.resolve([]),
      sql`select * from business_diffs where broker_id = ${id} order by created_at desc`,
      sql`select * from human_tasks where broker_id = ${id} and status = 'open' order by created_at desc`,
      runs.length > 0
        ? sql`select * from artifacts where run_id in ${sql(runs.map((run) => run.id))} and kind = 'visual-diff' order by created_at desc`
        : Promise.resolve([]),
      runs.length > 0
        ? sql`select * from artifacts where run_id in ${sql(runs.map((run) => run.id))} and kind <> 'visual-diff' and uri is not null order by created_at desc`
        : Promise.resolve([]),
      sql`select * from change_records where broker_id = ${id} and changed_area like 'Screenshot diff:%' order by created_at desc`,
      sql`select * from visual_diff_decisions where broker_id = ${id} order by created_at desc`,
      runs.length > 0
        ? sql`select * from flow_steps where run_id in ${sql(runs.map((run) => run.id))} order by started_at desc`
        : Promise.resolve([]),
    ]);
    const visualDiffs = createVisualDiffSummaries(
      artifactRows.map(dbRowToArtifact),
      changeRows.map(dbRowToChange),
      decisionRows.map(dbRowToVisualDiffDecision),
    );

    return {
      broker,
      latestRun,
      baselineRun,
      businessSnapshots: snapshotRows.map(dbRowToBusinessSnapshot),
      businessDiffs: diffRows.map(dbRowToBusinessDiff),
      visualDiffs,
      deepFlowCoverage: createDeepFlowCoverage(getBrokerScriptProfile(id), stepRows.map(dbRowToStep)),
      deepFlowEvidence: summarizeObservedDeepFlowEvidence(id, stepRows.map(dbRowToStep), evidenceArtifactRows.map(dbRowToArtifact)),
      openHumanTasks: taskRows.map(dbRowToHumanTask),
    };
  } catch (err) {
    throw new Error(`getBrokerBusinessProfile failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getBrokerById(id: string): Promise<BrokerTarget | undefined> {
  const sql = getDb();
  try {
    await ensureSchema(sql);
    const rows = await sql`select * from broker_targets where id = ${id}`;
    return rows.length > 0 ? dbRowToTarget(rows[0]) : undefined;
  } catch (err) {
    throw new Error(`getBrokerById failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function consumeResumeCheckpoint(
  id: string,
): Promise<{ resumeCheckpoint: ResumeCheckpoint; runDetail: RunDetail }> {
  const sql = getDb();
  try {
    const checkpointRows = await sql`select * from resume_checkpoints where id = ${id}`;
    if (checkpointRows.length === 0) {
      throw new Error("Resume checkpoint not found");
    }
    const checkpoint = dbRowToResumeCheckpoint(checkpointRows[0]);
    if (checkpoint.status === "consumed") {
      throw new Error("Resume checkpoint already consumed");
    }

    const existingStepRows = await sql`select * from flow_steps where run_id = ${checkpoint.runId} order by started_at`;
    const existingSteps = existingStepRows.map(dbRowToStep);
    const nextSteps = createResumedSteps(checkpoint, existingSteps.length);
    const settings = await getAutomationSettings();
    const assistedArtifacts = await createAssistedResumeArtifacts({
      checkpoint,
      steps: nextSteps,
      artifactRoot: process.env.ARTIFACT_ROOT ?? "artifacts",
      sensitiveArtifactPolicy: resolveSensitiveArtifactPolicy(settings),
    });

    await sql.begin(async (trx) => {
      for (const step of nextSteps) {
        await trx`
          insert into flow_steps (
            id, run_id, stage, url, status, started_at, ended_at,
            detected_labels, notes, sensitive, payload
          ) values (
            ${step.id},
            ${step.runId},
            ${step.stage},
            ${step.url},
            ${step.status},
            ${step.startedAt},
            ${step.endedAt ?? null},
            ${trx.array(step.detectedLabels)},
            ${step.notes},
            ${step.sensitive},
            ${trx.json(step)}
          )
        `;
      }

      for (const artifact of assistedArtifacts) {
        await trx`
          insert into artifacts (
            id, run_id, step_id, kind, privacy, uri, skipped_reason,
            retention_days, created_at, payload
          ) values (
            ${artifact.id},
            ${artifact.runId},
            ${artifact.stepId},
            ${artifact.kind},
            ${artifact.privacy},
            ${artifact.uri ?? null},
            ${artifact.skippedReason ?? null},
            ${artifact.retentionDays},
            ${artifact.createdAt},
            ${trx.json(artifact)}
          )
          on conflict (id) do nothing
        `;
      }

      await trx`
        update resume_checkpoints
        set
          status = 'consumed',
          consumed_at = now(),
          audit_trail = array_append(audit_trail, ${`Consumed by ${checkpoint.operator}. Resumed run with ${nextSteps.length} business steps.`})
        where id = ${id}
      `;

      await trx`
        update browser_sessions
        set
          status = 'completed',
          updated_at = now(),
          audit_trail = array_append(audit_trail, ${`Resume checkpoint ${id} consumed; assisted continuation recorded.`})
        where id = ${checkpoint.browserSessionRef}
      `;

      await trx`
        update automation_runs
        set
          status = 'completed',
          ended_at = now(),
          summary = 'Human-assisted run resumed and business checkpoints recorded.'
        where id = ${checkpoint.runId}
      `;
    });

    await persistScreenshotDiffsForRun(checkpoint.runId);
    await persistBusinessAnalysisForRun(checkpoint.runId);
    const updatedRows = await sql`select * from resume_checkpoints where id = ${id}`;
    const detail = await getRunDetail(checkpoint.runId);
    if (!detail) {
      throw new Error("Run not found after resume");
    }

    return {
      resumeCheckpoint: dbRowToResumeCheckpoint(updatedRows[0]),
      runDetail: detail,
    };
  } catch (err) {
    throw new Error(`consumeResumeCheckpoint failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function startMockRun(brokerId: string) {
  const sql = getDb();
  try {
    const { createMockRunnerEvents, materializeRunnerEvents } = await import("@/lib/runner");

    const targetRows = await sql`select * from broker_targets where id = ${brokerId}`;
    if (targetRows.length === 0) {
      return undefined;
    }
    const target = dbRowToTarget(targetRows[0]);

    const materialized = materializeRunnerEvents(target, createMockRunnerEvents(target));
    await persistMaterializedRun(materialized);

    return materialized;
  } catch (err) {
    throw new Error(`startMockRun failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function startLiveProbeRun(brokerId: string) {
  const sql = getDb();
  try {
    const { runLiveProbe } = await import("@/lib/live-probe-runner");

    const targetRows = await sql`select * from broker_targets where id = ${brokerId}`;
    if (targetRows.length === 0) {
      return undefined;
    }
    const target = dbRowToTarget(targetRows[0]);
    const materialized = await runLiveProbe(target);
    await persistMaterializedRun(materialized);
    return materialized;
  } catch (err) {
    throw new Error(`startLiveProbeRun failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function persistMaterializedRun(materialized: MaterializedLiveProbe) {
  const sql = getDb();
  await ensureSchema(sql);
  await sql.begin(async (trx) => {
    await trx`
      insert into automation_runs (
        id, broker_id, broker_name, started_at, ended_at, status,
        environment, operator, summary, payload
      ) values (
        ${materialized.run.id},
        ${materialized.run.brokerId},
        ${materialized.run.brokerName},
        ${materialized.run.startedAt},
        ${materialized.run.endedAt ?? null},
        ${materialized.run.status},
        ${materialized.run.environment},
        ${materialized.run.operator ?? null},
        ${materialized.run.summary},
        ${trx.json(materialized.run)}
      )
    `;

    for (const step of materialized.steps) {
      await trx`
        insert into flow_steps (
          id, run_id, stage, url, status, started_at, ended_at,
          detected_labels, notes, sensitive, payload
        ) values (
          ${step.id},
          ${step.runId},
          ${step.stage},
          ${step.url},
          ${step.status},
          ${step.startedAt},
          ${step.endedAt ?? null},
          ${trx.array(step.detectedLabels)},
          ${step.notes},
          ${step.sensitive},
          ${trx.json(step)}
        )
      `;
    }

    for (const artifact of materialized.artifacts) {
      await trx`
        insert into artifacts (
          id, run_id, step_id, kind, privacy, uri, skipped_reason,
          retention_days, created_at, payload
        ) values (
          ${artifact.id},
          ${artifact.runId},
          ${artifact.stepId},
          ${artifact.kind},
          ${artifact.privacy},
          ${artifact.uri ?? null},
          ${artifact.skippedReason ?? null},
          ${artifact.retentionDays},
          ${artifact.createdAt},
          ${trx.json(artifact)}
        )
      `;
    }

    for (const task of materialized.humanTasks) {
      await trx`
        insert into human_tasks (
          id, run_id, broker_id, broker_name, reason, status,
          browser_session_ref, instructions, created_at, completed_at,
          operator, audit_trail, payload
        ) values (
          ${task.id},
          ${task.runId},
          ${task.brokerId},
          ${task.brokerName},
          ${task.reason},
          ${task.status},
          ${task.browserSessionRef},
          ${task.instructions},
          ${task.createdAt},
          ${task.completedAt ?? null},
          ${task.operator ?? null},
          ${trx.array(task.auditTrail)},
          ${trx.json(task)}
        )
      `;
    }

    for (const session of materialized.browserSessions) {
      await trx`
        insert into browser_sessions (
          id, run_id, human_task_id, broker_id, broker_name, status,
          paused_stage, handoff_url, storage_state_path, context_path,
          created_at, updated_at, expires_at, last_known_url,
          takeover_instructions, audit_trail, payload
        ) values (
          ${session.id},
          ${session.runId},
          ${session.humanTaskId ?? null},
          ${session.brokerId},
          ${session.brokerName},
          ${session.status},
          ${session.pausedStage},
          ${session.handoffUrl},
          ${session.storageStatePath},
          ${session.contextPath},
          ${session.createdAt},
          ${session.updatedAt},
          ${session.expiresAt},
          ${session.lastKnownUrl ?? null},
          ${session.takeoverInstructions},
          ${trx.array(session.auditTrail)},
          ${trx.json(session)}
        )
      `;
    }
  });
  await persistScreenshotDiffsForRun(materialized.run.id);
  await persistBusinessAnalysisForRun(materialized.run.id);
}

async function persistScreenshotDiffsForRun(runId: string) {
  const sql = getDb();
  const currentRunRows = await sql`select * from automation_runs where id = ${runId}`;
  if (currentRunRows.length === 0) {
    return;
  }

  const currentRun = dbRowToRun(currentRunRows[0]);
  const baselineRows = await sql`
    select *
    from automation_runs
    where broker_id = ${currentRun.brokerId}
      and id <> ${currentRun.id}
    order by started_at desc
  `;
  if (baselineRows.length === 0) {
    return;
  }

  const baselineRun = selectScreenshotBaselineRun({
    currentRunId: currentRun.id,
    candidateRuns: baselineRows.map(dbRowToRun),
  });
  if (!baselineRun) {
    return;
  }
  const [currentStepRows, currentArtifactRows, baselineStepRows, baselineArtifactRows, baselineOverridesByStage] = await Promise.all([
    sql`select * from flow_steps where run_id = ${currentRun.id}`,
    sql`select * from artifacts where run_id = ${currentRun.id}`,
    sql`select * from flow_steps where run_id = ${baselineRun.id}`,
    sql`select * from artifacts where run_id = ${baselineRun.id}`,
    getAcceptedScreenshotBaselineOverrides(currentRun),
  ]);

  const plan = await createScreenshotDiffPlan({
    baselineRun,
    currentRun,
    baselineSteps: baselineStepRows.map(dbRowToStep),
    currentSteps: currentStepRows.map(dbRowToStep),
    baselineArtifacts: baselineArtifactRows.map(dbRowToArtifact),
    baselineOverridesByStage,
    currentArtifacts: currentArtifactRows.map(dbRowToArtifact),
    artifactRoot: process.env.ARTIFACT_ROOT ?? "artifacts",
  });
  if (plan.artifacts.length === 0 && plan.changes.length === 0) {
    return;
  }

  await sql.begin(async (trx) => {
    for (const artifact of plan.artifacts) {
      await trx`
        insert into artifacts (
          id, run_id, step_id, kind, privacy, uri, skipped_reason,
          retention_days, created_at, payload
        ) values (
          ${artifact.id},
          ${artifact.runId},
          ${artifact.stepId},
          ${artifact.kind},
          ${artifact.privacy},
          ${artifact.uri ?? null},
          ${artifact.skippedReason ?? null},
          ${artifact.retentionDays},
          ${artifact.createdAt},
          ${trx.json(artifact)}
        )
        on conflict (id) do nothing
      `;
    }

    for (const change of plan.changes) {
      await trx`
        insert into change_records (
          id, broker_id, broker_name, baseline_run_id, current_run_id,
          changed_area, severity, analyst_decision, summary, notes,
          created_at, payload
        ) values (
          ${change.id},
          ${change.brokerId},
          ${change.brokerName},
          ${change.baselineRunId ?? null},
          ${change.currentRunId ?? null},
          ${change.changedArea},
          ${change.severity},
          ${change.analystDecision},
          ${change.summary},
          ${change.notes ?? null},
          ${change.createdAt},
          ${trx.json(change)}
        )
        on conflict (id) do nothing
      `;
    }
  });
}

async function getAcceptedScreenshotBaselineOverrides(
  currentRun: AutomationRun,
): Promise<Record<string, ScreenshotStageBaseline>> {
  const sql = getDb();
  const decisionRows = await sql`
    select *
    from visual_diff_decisions
    where broker_id = ${currentRun.brokerId}
      and decision = 'accepted'
    order by created_at desc
  `;
  const latestDecisions = latestAcceptedVisualDiffDecisionsByStage(
    decisionRows.map(dbRowToVisualDiffDecision),
  );
  if (latestDecisions.length === 0) {
    return {};
  }

  const visualArtifactRows = await sql`
    select *
    from artifacts
    where id in ${sql(latestDecisions.map((decision) => decision.artifactId))}
      and kind = 'visual-diff'
  `;
  const visualArtifacts = visualArtifactRows.map(dbRowToArtifact);
  const visualArtifactsById = new Map(visualArtifacts.map((artifact) => [artifact.id, artifact]));
  const baselineRunIds = [...new Set(visualArtifacts.map((artifact) => artifact.runId))]
    .filter((runId) => runId !== currentRun.id);

  if (baselineRunIds.length === 0) {
    return {};
  }

  const [runRows, stepRows, screenshotRows] = await Promise.all([
    sql`
      select *
      from automation_runs
      where id in ${sql(baselineRunIds)}
        and status = 'completed'
    `,
    sql`
      select *
      from flow_steps
      where run_id in ${sql(baselineRunIds)}
    `,
    sql`
      select *
      from artifacts
      where run_id in ${sql(baselineRunIds)}
        and kind = 'screenshot'
        and uri is not null
    `,
  ]);

  const runsById = new Map(runRows.map((row) => {
    const run = dbRowToRun(row);
    return [run.id, run] as const;
  }));
  const stepsById = new Map(stepRows.map((row) => {
    const step = dbRowToStep(row);
    return [step.id, step] as const;
  }));
  const screenshotsByStepId = new Map(screenshotRows.map((row) => {
    const artifact = dbRowToArtifact(row);
    return [artifact.stepId, artifact] as const;
  }));

  const overrides: Record<string, ScreenshotStageBaseline> = {};
  for (const decision of latestDecisions) {
    const visualArtifact = visualArtifactsById.get(decision.artifactId);
    if (!visualArtifact || visualArtifact.runId === currentRun.id) {
      continue;
    }

    const run = runsById.get(visualArtifact.runId);
    const step = stepsById.get(visualArtifact.stepId);
    const artifact = screenshotsByStepId.get(visualArtifact.stepId);
    if (!run || !step || !artifact || step.stage !== decision.stage) {
      continue;
    }

    overrides[decision.stage] = { run, step, artifact };
  }

  return overrides;
}

export async function getBrokerMatrix(): Promise<BrokerMatrixRow[]> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const [targets, runs, steps, tasks, changes] = await Promise.all([
      sql`select * from broker_targets order by bestbrokers_rank`,
      sql`select * from automation_runs`,
      sql`select * from flow_steps`,
      sql`select * from human_tasks`,
      sql`select * from change_records`,
    ]);

    const targetList = targets.map(dbRowToTarget);
    const runList = runs.map(dbRowToRun);
    const stepList = steps.map(dbRowToStep);
    const taskList = tasks.map(dbRowToHumanTask);
    const changeList = changes.map(dbRowToChange);

    return targetList.map((target) => {
      const brokerRuns = runList.filter((run) => run.brokerId === target.id);
      const latestRun = brokerRuns.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
      const brokerSteps = stepList.filter((step) => brokerRuns.some((run) => run.id === step.runId));
      const runSteps = latestRun ? brokerSteps.filter((step) => step.runId === latestRun.id) : [];
      const stageStatuses = Object.fromEntries(
        stages.map((stage) => [stage, "not-run"]),
      ) as BrokerMatrixRow["stageStatuses"];

      for (const step of runSteps) {
        stageStatuses[step.stage] = step.status;
      }

      return {
        ...target,
        latestRun,
        stageStatuses,
        openHumanTasks: taskList.filter((task) => task.brokerId === target.id && task.status === "open").length,
        changeCount: changeList.filter((change) => change.brokerId === target.id).length,
        profileQuality: createProfileQuality({
          target,
          latestRun,
          latestRunSteps: runSteps,
          openHumanTasks: taskList.filter((task) => task.brokerId === target.id && task.status === "open"),
        }),
        deepFlowCoverage: createDeepFlowCoverage(getBrokerScriptProfile(target.id), brokerSteps),
      };
    });
  } catch (err) {
    throw new Error(`getBrokerMatrix failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getOperationalSummary(): Promise<{
  targetCount: number;
  sourceStatus: string;
  sourceCapturedAt: string;
  targets: number;
  enabledTargets: number;
  runs: number;
  pausedRuns: number;
  openHumanTasks: number;
  changes: number;
}> {
  const sql = await getSeededDb();
  try {
    await ensureSchema(sql);
    const snapshotRows = await sql`select * from bestbrokers_snapshots order by captured_at desc limit 1`;
    const snapshot = snapshotRows.length > 0 ? dbRowToSnapshot(snapshotRows[0]) : null;

    const [
      targetCount,
      enabledTargetCount,
      runCount,
      pausedRunCount,
      openTaskCount,
      changeCount,
    ] = await Promise.all([
      sql`select count(*) as c from broker_targets`,
      sql`select count(*) as c from broker_targets where enabled = true`,
      sql`select count(*) as c from automation_runs`,
      sql`select count(*) as c from automation_runs where status = 'paused'`,
      sql`select count(*) as c from human_tasks where status = 'open'`,
      sql`select count(*) as c from change_records`,
    ]);

    return {
      targetCount: snapshot?.targetCount ?? 0,
      sourceStatus: snapshot?.sourceStatus ?? "unknown",
      sourceCapturedAt: snapshot?.capturedAt ?? "",
      targets: Number(targetCount[0].c),
      enabledTargets: Number(enabledTargetCount[0].c),
      runs: Number(runCount[0].c),
      pausedRuns: Number(pausedRunCount[0].c),
      openHumanTasks: Number(openTaskCount[0].c),
      changes: Number(changeCount[0].c),
    };
  } catch (err) {
    throw new Error(`getOperationalSummary failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getAutomationReport(): Promise<AutomationReport> {
  try {
    const sql = await getSeededDb();
    await ensureSchema(sql);
    const [summary, matrix, businessDiffs, changes, humanTasks, visualDiffRows, visualDecisionRows, signupStepRows] = await Promise.all([
      getOperationalSummary(),
      getBrokerMatrix(),
      listBusinessDiffs(),
      listChanges(),
      listHumanTasks(),
      sql`select * from artifacts where kind = 'visual-diff' order by created_at desc`,
      sql`select * from visual_diff_decisions order by created_at desc`,
      sql`select * from flow_steps where stage = 'signup' order by started_at desc`,
    ]);

    return createAutomationReport({
      summary,
      matrix,
      profileQuality: summarizeProfileQuality(matrix.map((broker) => broker.profileQuality)),
      businessDiffs,
      changes,
      visualDiffArtifacts: visualDiffRows.map(dbRowToArtifact),
      visualDiffDecisions: visualDecisionRows.map(dbRowToVisualDiffDecision),
      humanTasks,
      flowSteps: signupStepRows.map(dbRowToStep),
    });
  } catch (err) {
    throw new Error(`getAutomationReport failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function refreshBatchStatus(batchId: string) {
  const sql = getDb();
  const itemRows = await sql`select * from run_queue_items where batch_id = ${batchId}`;
  const items = itemRows.map(dbRowToRunQueueItem);
  const status = computeBatchStatus(items);
  const summary = `${items.filter((item) => item.status === "completed").length} completed, ${items.filter((item) => item.status === "paused").length} paused, ${items.filter((item) => item.status === "failed").length} failed.`;

  await sql`
    update run_batches
    set
      status = ${status},
      ended_at = case when ${status} in ('completed', 'completed-with-pauses', 'partial-failed', 'failed') then now() else ended_at end,
      summary = ${summary},
      payload = payload || ${sql.json({ status, summary })}
    where id = ${batchId}
  `;
}

function computeBatchStatus(items: RunQueueItem[]): RunBatch["status"] {
  if (items.length === 0) {
    return "queued";
  }
  if (items.some((item) => item.status === "running")) {
    return "running";
  }
  if (items.some((item) => item.status === "queued")) {
    return items.some((item) => item.status === "paused" || item.status === "failed" || item.status === "completed")
      ? "running"
      : "queued";
  }
  const paused = items.some((item) => item.status === "paused");
  const failed = items.some((item) => item.status === "failed");
  const completed = items.some((item) => item.status === "completed");
  if (failed && completed) {
    return "partial-failed";
  }
  if (paused && completed) {
    return "completed-with-pauses";
  }
  if (paused) {
    return "paused";
  }
  if (failed) {
    return "failed";
  }
  return "completed";
}

function resumeStageForTask(task: HumanTask): FlowStage {
  if (task.reason === "kyc") {
    return "kyc";
  }
  if (task.reason === "poa") {
    return "poa";
  }
  if (task.reason === "email") {
    return "profile";
  }
  return "signup";
}

function createResumedSteps(checkpoint: ResumeCheckpoint, existingCount: number): FlowStep[] {
  const now = new Date().toISOString();
  const baseUrl = `session://${checkpoint.browserSessionRef}`;
  const definitions: Array<Pick<FlowStep, "stage" | "url" | "status" | "detectedLabels" | "notes" | "sensitive">> = [
    {
      stage: "profile",
      url: `${baseUrl}/profile`,
      status: "passed",
      detectedLabels: [
        "deep-flow-stage:profile",
        `broker-stage:${checkpoint.brokerId}:profile`,
        "profile-fields",
        "required-field:country of residence",
        "required-field:date of birth",
      ],
      notes: "Operator-assisted resume captured profile requirement schema.",
      sensitive: false,
    },
    {
      stage: "suitability",
      url: `${baseUrl}/suitability`,
      status: "passed",
      detectedLabels: [
        "deep-flow-stage:suitability",
        `broker-stage:${checkpoint.brokerId}:suitability`,
        "suitability-questionnaire",
        "suitability-question:trading experience",
      ],
      notes: "Suitability questionnaire requirement schema captured after human checkpoint.",
      sensitive: false,
    },
    {
      stage: "kyc",
      url: `${baseUrl}/identity-verification`,
      status: "paused",
      detectedLabels: [
        "deep-flow-stage:kyc",
        `broker-stage:${checkpoint.brokerId}:kyc`,
        "identity-verification",
        "document-requested:government identity document",
      ],
      notes: "KYC requirement schema captured. Raw test screenshot persisted for controlled baseline comparison; identity values remain test-only.",
      sensitive: true,
    },
    {
      stage: "poa",
      url: `${baseUrl}/proof-of-address`,
      status: "paused",
      detectedLabels: [
        "deep-flow-stage:poa",
        `broker-stage:${checkpoint.brokerId}:poa`,
        "proof-of-address",
        "document-requested:proof of address",
      ],
      notes: "POA requirement schema captured. Raw test screenshot persisted for controlled baseline comparison; documents remain test-only.",
      sensitive: true,
    },
    {
      stage: "deposit-gate",
      url: `${baseUrl}/deposit`,
      status: "passed",
      detectedLabels: [
        "deep-flow-stage:deposit-gate",
        `broker-stage:${checkpoint.brokerId}:deposit-gate`,
        "deposit-gate:after-poa",
      ],
      notes: "Deposit gate appears after KYC/POA requirements in assisted resume flow.",
      sensitive: false,
    },
  ];

  return definitions.map((definition, index) => ({
    id: `${checkpoint.runId}-step-${existingCount + index + 1}`,
    runId: checkpoint.runId,
    startedAt: now,
    endedAt: now,
    ...definition,
  }));
}

async function persistBusinessAnalysisForRun(runId: string) {
  const sql = getDb();
  const runRows = await sql`select * from automation_runs where id = ${runId}`;
  if (runRows.length === 0) {
    return;
  }

  const run = dbRowToRun(runRows[0]);
  const stepRows = await sql`select * from flow_steps where run_id = ${runId} order by started_at`;
  const steps = stepRows.map(dbRowToStep);
  const currentArtifacts = (await sql`select * from artifacts where run_id = ${runId} order by created_at`).map(dbRowToArtifact);
  const snapshots = steps.map((step) => createSnapshotForStep(step, snapshotContextForStep(step)));

  const baselineRunRows = await sql`
    select * from automation_runs
    where broker_id = ${run.brokerId}
      and id <> ${run.id}
      and status = 'completed'
    order by started_at desc
    limit 1
  `;
  const baselineRun = baselineRunRows.length > 0 ? dbRowToRun(baselineRunRows[0]) : undefined;
  const baselineSnapshots = baselineRun
    ? (await sql`select * from step_business_snapshots where run_id = ${baselineRun.id}`).map(dbRowToBusinessSnapshot)
    : [];
  const diffs = createBusinessDiffs({
    brokerId: run.brokerId,
    brokerName: run.brokerName,
    currentRunId: run.id,
    baselineRunId: baselineRun?.id,
    baselineSnapshots,
    currentSnapshots: snapshots,
    currentArtifacts,
  });

  await sql.begin(async (trx) => {
    await trx`delete from business_diffs where current_run_id = ${runId}`;
    await trx`delete from step_business_snapshots where run_id = ${runId}`;

    for (const snapshot of snapshots) {
      await trx`
        insert into step_business_snapshots (
          id, run_id, step_id, stage, snapshot_json, sensitivity,
          comparable_hash, created_at, payload
        ) values (
          ${snapshot.id},
          ${snapshot.runId},
          ${snapshot.stepId},
          ${snapshot.stage},
          ${trx.json(snapshot.snapshotJson)},
          ${snapshot.sensitivity},
          ${snapshot.comparableHash},
          ${snapshot.createdAt},
          ${trx.json(snapshot)}
        )
      `;
    }

    for (const diff of diffs) {
      await trx`
        insert into business_diffs (
          id, broker_id, broker_name, baseline_run_id, current_run_id,
          stage, category, severity, title, summary, before_json, after_json,
          evidence_artifact_ids, decision, notes, created_at, payload
        ) values (
          ${diff.id},
          ${diff.brokerId},
          ${diff.brokerName},
          ${diff.baselineRunId ?? null},
          ${diff.currentRunId},
          ${diff.stage},
          ${diff.category},
          ${diff.severity},
          ${diff.title},
          ${diff.summary},
          ${diff.beforeJson ? trx.json(diff.beforeJson) : null},
          ${trx.json(diff.afterJson)},
          ${trx.array(diff.evidenceArtifactIds)},
          ${diff.decision},
          ${diff.notes ?? null},
          ${diff.createdAt},
          ${trx.json(diff)}
        )
      `;
    }
  });
}

async function persistBusinessDiffsFromStoredSnapshotsForRun(runId: string) {
  const sql = getDb();
  const runRows = await sql`select * from automation_runs where id = ${runId}`;
  if (runRows.length === 0) {
    return;
  }

  const run = dbRowToRun(runRows[0]);
  const currentSnapshots = (await sql`
    select * from step_business_snapshots
    where run_id = ${runId}
    order by created_at
  `).map(dbRowToBusinessSnapshot);
  const currentArtifacts = (await sql`
    select * from artifacts
    where run_id = ${runId}
    order by created_at
  `).map(dbRowToArtifact);
  const baselineRunRows = await sql`
    select * from automation_runs
    where broker_id = ${run.brokerId}
      and id <> ${run.id}
      and status = 'completed'
    order by started_at desc
    limit 1
  `;
  const baselineRun = baselineRunRows.length > 0 ? dbRowToRun(baselineRunRows[0]) : undefined;
  const baselineSnapshots = baselineRun
    ? (await sql`select * from step_business_snapshots where run_id = ${baselineRun.id}`).map(dbRowToBusinessSnapshot)
    : [];
  const diffs = createBusinessDiffs({
    brokerId: run.brokerId,
    brokerName: run.brokerName,
    currentRunId: run.id,
    baselineRunId: baselineRun?.id,
    baselineSnapshots,
    currentSnapshots,
    currentArtifacts,
  });

  await sql.begin(async (trx) => {
    await trx`delete from business_diffs where current_run_id = ${runId}`;
    for (const diff of diffs) {
      await trx`
        insert into business_diffs (
          id, broker_id, broker_name, baseline_run_id, current_run_id,
          stage, category, severity, title, summary, before_json, after_json,
          evidence_artifact_ids, decision, notes, created_at, payload
        ) values (
          ${diff.id},
          ${diff.brokerId},
          ${diff.brokerName},
          ${diff.baselineRunId ?? null},
          ${diff.currentRunId},
          ${diff.stage},
          ${diff.category},
          ${diff.severity},
          ${diff.title},
          ${diff.summary},
          ${diff.beforeJson ? trx.json(diff.beforeJson) : null},
          ${trx.json(diff.afterJson)},
          ${trx.array(diff.evidenceArtifactIds)},
          ${diff.decision},
          ${diff.notes ?? null},
          ${diff.createdAt},
          ${trx.json(diff)}
        )
      `;
    }
  });
}

function snapshotContextForStep(step: FlowStep): BusinessSnapshotJson {
  const fallback = fallbackSnapshotContextForStep(step);
  return businessSnapshotFromLabels(step.detectedLabels, fallback);
}

function fallbackSnapshotContextForStep(step: FlowStep): BusinessSnapshotJson {
  if (step.stage === "signup") {
    return {
      requiredFields: ["email", "password", "country"],
      optionalFields: ["referral code"],
    };
  }
  if (step.stage === "email-verification") {
    return {
      manualBlockerReason: "Email verification requires operator access to the authorized test inbox.",
    };
  }
  if (step.stage === "profile") {
    return {
      requiredFields: ["first name", "last name", "date of birth", "country of residence"],
      accountTypeOptions: ["individual"],
    };
  }
  if (step.stage === "suitability") {
    return {
      suitabilityQuestions: ["trading experience", "risk tolerance", "employment status"],
    };
  }
  if (step.stage === "kyc") {
    return {
      requiredFields: ["identity document type"],
      documentsRequested: ["government identity document"],
      operatorNotes: step.notes,
    };
  }
  if (step.stage === "poa") {
    return {
      documentsRequested: ["proof of address"],
      operatorNotes: step.notes,
    };
  }
  if (step.stage === "deposit-gate") {
    return {
      depositGateState: "after-poa" as const,
    };
  }
  if (step.stage === "source-monitor") {
    return {
      optionalFields: ["BestBrokers CFD rank", "regulator source metadata"],
    };
  }
  return {};
}

async function upsertAutomationSettings(settings: AutomationSettings) {
  const sql = getDb();
  await sql`
    insert into automation_settings (
      id, source_url, default_run_mode, schedule_enabled, schedule_cron,
      artifact_retention_days, sensitive_artifact_policy, test_persona_ref,
      credential_vault_ref, updated_at, updated_by, audit_trail, payload
    ) values (
      ${settings.id},
      ${settings.sourceUrl},
      ${settings.defaultRunMode},
      ${settings.scheduleEnabled},
      ${settings.scheduleCron},
      ${settings.artifactRetentionDays},
      ${settings.sensitiveArtifactPolicy},
      ${settings.testPersonaRef},
      ${settings.credentialVaultRef},
      ${settings.updatedAt},
      ${settings.updatedBy},
      ${sql.array(settings.auditTrail)},
      ${sql.json(settings)}
    )
    on conflict (id) do update set
      source_url = excluded.source_url,
      default_run_mode = excluded.default_run_mode,
      schedule_enabled = excluded.schedule_enabled,
      schedule_cron = excluded.schedule_cron,
      artifact_retention_days = excluded.artifact_retention_days,
      sensitive_artifact_policy = excluded.sensitive_artifact_policy,
      test_persona_ref = excluded.test_persona_ref,
      credential_vault_ref = excluded.credential_vault_ref,
      updated_at = excluded.updated_at,
      updated_by = excluded.updated_by,
      audit_trail = excluded.audit_trail,
      payload = excluded.payload
  `;
}
