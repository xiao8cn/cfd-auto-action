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

function dbRowToSnapshot(row: any): BestBrokersSnapshot {
  return {
    id: row.id,
    capturedAt: row.captured_at,
    sourceUrl: row.source_url,
    sourceStatus: row.source_status,
    topN: row.top_n,
    brokerCount: row.broker_count,
    targets: [],
    notes: row.notes,
  };
}

function dbRowToTarget(row: any): BrokerTarget {
  return {
    id: row.id,
    name: row.name,
    canonicalUrl: row.canonical_url,
    bestBrokersReviewUrl: row.bestbrokers_review_url,
    bestBrokersRank: row.bestbrokers_rank,
    previousRank: row.previous_rank ?? undefined,
    trustScore: row.trust_score ?? undefined,
    jurisdictions: row.jurisdictions ?? [],
    enabled: row.enabled,
    scriptProfile: row.script_profile,
    riskNotes: row.risk_notes,
    source: row.source,
    sourceCapturedAt: row.source_captured_at,
  };
}

function dbRowToRun(row: any): AutomationRun {
  return {
    id: row.id,
    brokerId: row.broker_id,
    brokerName: row.broker_name,
    startedAt: row.started_at,
    endedAt: row.ended_at ?? undefined,
    status: row.status,
    environment: row.environment,
    operator: row.operator ?? undefined,
    summary: row.summary,
  };
}

function dbRowToStep(row: any): FlowStep {
  return {
    id: row.id,
    runId: row.run_id,
    stage: row.stage,
    url: row.url,
    status: row.status,
    startedAt: row.started_at,
    endedAt: row.ended_at ?? undefined,
    detectedLabels: row.detected_labels ?? [],
    notes: row.notes,
    sensitive: row.sensitive,
  };
}

function dbRowToArtifact(row: any): Artifact {
  return {
    id: row.id,
    runId: row.run_id,
    stepId: row.step_id,
    kind: row.kind,
    privacy: row.privacy,
    uri: row.uri ?? undefined,
    skippedReason: row.skipped_reason ?? undefined,
    createdAt: row.created_at,
    retentionDays: row.retention_days,
  };
}

function dbRowToHumanTask(row: any): HumanTask {
  return {
    id: row.id,
    runId: row.run_id,
    brokerId: row.broker_id,
    brokerName: row.broker_name,
    reason: row.reason,
    status: row.status,
    browserSessionRef: row.browser_session_ref,
    instructions: row.instructions,
    createdAt: row.created_at,
    completedAt: row.completed_at ?? undefined,
    operator: row.operator ?? undefined,
    auditTrail: row.audit_trail ?? [],
  };
}

function dbRowToChange(row: any): ChangeRecord {
  return {
    id: row.id,
    brokerId: row.broker_id,
    brokerName: row.broker_name,
    baselineRunId: row.baseline_run_id ?? undefined,
    currentRunId: row.current_run_id ?? undefined,
    changedArea: row.changed_area,
    severity: row.severity,
    analystDecision: row.analyst_decision,
    summary: row.summary,
    createdAt: row.created_at,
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
  } catch (err: any) {
    throw new Error(`getSourceSnapshot failed: ${err.message}`);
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
  } catch (err: any) {
    throw new Error(`replaceSourceSnapshot failed: ${err.message}`);
  }
}

export async function listBrokerTargets(): Promise<BrokerTarget[]> {
  const sql = getDb();
  try {
    const rows = await sql`select * from broker_targets order by bestbrokers_rank`;
    return rows.map(dbRowToTarget);
  } catch (err: any) {
    throw new Error(`listBrokerTargets failed: ${err.message}`);
  }
}

export async function listRuns(): Promise<AutomationRun[]> {
  const sql = getDb();
  try {
    const rows = await sql`select * from automation_runs order by started_at desc`;
    return rows.map(dbRowToRun);
  } catch (err: any) {
    throw new Error(`listRuns failed: ${err.message}`);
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
  } catch (err: any) {
    throw new Error(`getRunDetail failed: ${err.message}`);
  }
}

export async function listHumanTasks(): Promise<HumanTask[]> {
  const sql = getDb();
  try {
    const rows = await sql`select * from human_tasks order by created_at desc`;
    return rows.map(dbRowToHumanTask);
  } catch (err: any) {
    throw new Error(`listHumanTasks failed: ${err.message}`);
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
  } catch (err: any) {
    throw new Error(`completeHumanTask failed: ${err.message}`);
  }
}

export async function listChanges(): Promise<ChangeRecord[]> {
  const sql = getDb();
  try {
    const rows = await sql`select * from change_records order by created_at desc`;
    return rows.map(dbRowToChange);
  } catch (err: any) {
    throw new Error(`listChanges failed: ${err.message}`);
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
  } catch (err: any) {
    throw new Error(`startMockRun failed: ${err.message}`);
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
  } catch (err: any) {
    throw new Error(`getBrokerMatrix failed: ${err.message}`);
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
  } catch (err: any) {
    throw new Error(`getOperationalSummary failed: ${err.message}`);
  }
}
