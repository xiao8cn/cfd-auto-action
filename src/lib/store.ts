import { getDb } from "@/lib/db";
import type {
  Artifact,
  AutomationRun,
  BestBrokersSnapshot,
  BrokerMatrixRow,
  BrokerTarget,
  ChangeRecord,
  FlowStage,
  FlowStep,
  HumanTask,
} from "@/lib/types";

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

function dbRowToSnapshot(row: DbRow): BestBrokersSnapshot {
  return {
    id: str(row, "id"),
    capturedAt: str(row, "captured_at"),
    sourceUrl: str(row, "source_url"),
    sourceStatus: str(row, "source_status") as BestBrokersSnapshot["sourceStatus"],
    topN: num(row, "top_n"),
    brokerCount: num(row, "broker_count"),
    targets: [],
    notes: str(row, "notes"),
  };
}

function dbRowToTarget(row: DbRow): BrokerTarget {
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
    createdAt: str(row, "created_at"),
  };
}

// ── Exported store functions ──

export async function getSourceSnapshot(): Promise<BestBrokersSnapshot> {
  const sql = getDb();
  try {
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

export async function replaceSourceSnapshot(snapshot: BestBrokersSnapshot): Promise<void> {
  const sql = getDb();
  try {
    await sql.begin(async (trx) => {
      await trx`
        insert into bestbrokers_snapshots (
          id, captured_at, source_url, source_status, top_n, broker_count, notes, payload
        ) values (
          ${snapshot.id},
          ${snapshot.capturedAt},
          ${snapshot.sourceUrl},
          ${snapshot.sourceStatus},
          ${snapshot.topN},
          ${snapshot.brokerCount},
          ${snapshot.notes},
          ${trx.json(snapshot)}
        )
      `;
      await trx`delete from broker_targets`;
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
        `;
      }
    });
  } catch (err) {
    throw new Error(`replaceSourceSnapshot failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listBrokerTargets(): Promise<BrokerTarget[]> {
  const sql = getDb();
  try {
    const rows = await sql`select * from broker_targets order by bestbrokers_rank`;
    return rows.map(dbRowToTarget);
  } catch (err) {
    throw new Error(`listBrokerTargets failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listRuns(): Promise<AutomationRun[]> {
  const sql = getDb();
  try {
    const rows = await sql`select * from automation_runs order by started_at desc`;
    return rows.map(dbRowToRun);
  } catch (err) {
    throw new Error(`listRuns failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getRunDetail(
  id: string,
): Promise<{ run: AutomationRun; steps: FlowStep[]; artifacts: Artifact[]; humanTasks: HumanTask[] } | undefined> {
  const sql = getDb();
  try {
    const runRows = await sql`select * from automation_runs where id = ${id}`;
    if (runRows.length === 0) {
      return undefined;
    }
    const run = dbRowToRun(runRows[0]);
    const [steps, artifacts, humanTasks] = await Promise.all([
      sql`select * from flow_steps where run_id = ${id} order by started_at`,
      sql`select * from artifacts where run_id = ${id} order by created_at`,
      sql`select * from human_tasks where run_id = ${id} order by created_at desc`,
    ]);
    return {
      run,
      steps: steps.map(dbRowToStep),
      artifacts: artifacts.map(dbRowToArtifact),
      humanTasks: humanTasks.map(dbRowToHumanTask),
    };
  } catch (err) {
    throw new Error(`getRunDetail failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listHumanTasks(): Promise<HumanTask[]> {
  const sql = getDb();
  try {
    const rows = await sql`select * from human_tasks order by created_at desc`;
    return rows.map(dbRowToHumanTask);
  } catch (err) {
    throw new Error(`listHumanTasks failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function completeHumanTask(
  id: string,
  operator = "local-operator",
): Promise<HumanTask | undefined> {
  const sql = getDb();
  try {
    const existing = await sql`select * from human_tasks where id = ${id}`;
    if (existing.length === 0) {
      return undefined;
    }
    const task = dbRowToHumanTask(existing[0]);
    const auditTrail = [
      ...task.auditTrail,
      `Completed by ${operator}. Runner may resume from the same browser session.`,
    ];
    const rows = await sql`
      update human_tasks
      set
        status = 'completed',
        completed_at = now(),
        operator = ${operator},
        audit_trail = ${sql.array(auditTrail)}
      where id = ${id}
      returning *
    `;
    return dbRowToHumanTask(rows[0]);
  } catch (err) {
    throw new Error(`completeHumanTask failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function listChanges(): Promise<ChangeRecord[]> {
  const sql = getDb();
  try {
    const rows = await sql`select * from change_records order by created_at desc`;
    return rows.map(dbRowToChange);
  } catch (err) {
    throw new Error(`listChanges failed: ${err instanceof Error ? err.message : String(err)}`);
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
    });

    return materialized;
  } catch (err) {
    throw new Error(`startMockRun failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getBrokerMatrix(): Promise<BrokerMatrixRow[]> {
  const sql = getDb();
  try {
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
      const runSteps = latestRun ? stepList.filter((step) => step.runId === latestRun.id) : [];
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
      };
    });
  } catch (err) {
    throw new Error(`getBrokerMatrix failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function getOperationalSummary(): Promise<{
  topN: number;
  sourceStatus: string;
  sourceCapturedAt: string;
  targets: number;
  enabledTargets: number;
  runs: number;
  pausedRuns: number;
  openHumanTasks: number;
  changes: number;
}> {
  const sql = getDb();
  try {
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
      topN: snapshot?.topN ?? 0,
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
