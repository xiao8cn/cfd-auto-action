import fs from "node:fs/promises";
import path from "node:path";
import { createBestBrokersSnapshot } from "@/lib/bestbrokers";
import type {
  Artifact,
  AutomationRun,
  BestBrokersSnapshot,
  BrokerTarget,
  ChangeRecord,
  FlowStep,
  HumanTask,
} from "@/lib/types";
import type postgres from "postgres";

let schemaEnsurePromise: Promise<void> | null = null;

export async function ensureSchema(sql: postgres.Sql) {
  if (schemaEnsurePromise) {
    return schemaEnsurePromise;
  }

  schemaEnsurePromise = applySchema(sql).catch((err) => {
    schemaEnsurePromise = null;
    throw err;
  });

  return schemaEnsurePromise;
}

async function applySchema(sql: postgres.Sql) {
  const schemaPath = path.join(/*turbopackIgnore: true*/ process.cwd(), "src", "lib", "schema.sql");
  const schemaSql = await fs.readFile(schemaPath, "utf8");
  const statements = schemaSql
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);

  for (const statement of statements) {
    await sql.unsafe(`${statement};`);
  }
}

export function resetSchemaEnsureForTests() {
  schemaEnsurePromise = null;
}

async function insertSnapshot(sql: postgres.Sql, snapshot: BestBrokersSnapshot) {
  await sql`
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
      ${sql.json(snapshot)}
    )
  `;
}

async function insertBrokerTarget(sql: postgres.Sql, target: BrokerTarget) {
  await sql`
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
      ${sql.array(target.jurisdictions)},
      ${target.enabled},
      ${target.scriptProfile},
      ${target.riskNotes},
      ${target.source},
      ${target.sourceCapturedAt},
      ${sql.json(target)}
    )
  `;
}

async function insertRun(sql: postgres.Sql, run: AutomationRun) {
  await sql`
    insert into automation_runs (
      id, broker_id, broker_name, started_at, ended_at, status,
      environment, operator, summary, payload
    ) values (
      ${run.id},
      ${run.brokerId},
      ${run.brokerName},
      ${run.startedAt},
      ${run.endedAt ?? null},
      ${run.status},
      ${run.environment},
      ${run.operator ?? null},
      ${run.summary},
      ${sql.json(run)}
    )
  `;
}

async function insertStep(sql: postgres.Sql, step: FlowStep) {
  await sql`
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
      ${sql.array(step.detectedLabels)},
      ${step.notes},
      ${step.sensitive},
      ${sql.json(step)}
    )
  `;
}

async function insertArtifact(sql: postgres.Sql, artifact: Artifact) {
  await sql`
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
      ${sql.json(artifact)}
    )
  `;
}

async function insertHumanTask(sql: postgres.Sql, task: HumanTask) {
  await sql`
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
      ${sql.array(task.auditTrail)},
      ${sql.json(task)}
    )
  `;
}

async function insertChange(sql: postgres.Sql, change: ChangeRecord) {
  await sql`
    insert into change_records (
      id, broker_id, broker_name, baseline_run_id, current_run_id,
      changed_area, severity, analyst_decision, summary, created_at, payload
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
      ${change.createdAt},
      ${sql.json(change)}
    )
  `;
}

export async function seedDatabase(sql: postgres.Sql): Promise<{ seeded: boolean }> {
  await ensureSchema(sql);

  const existing = await sql`select name from broker_targets order by bestbrokers_rank limit 1`;
  if (existing.length > 0 && existing[0].name === "Fusion Markets") {
    return { seeded: false };
  }

  try {
    await sql.begin(async (trx) => {
      const db = trx as unknown as postgres.Sql;
      await db`delete from artifacts`;
      await db`delete from browser_sessions`;
      await db`delete from human_tasks`;
      await db`delete from flow_steps`;
      await db`delete from change_records`;
      await db`delete from automation_runs`;
      await db`delete from broker_targets`;
      await db`delete from bestbrokers_snapshots`;

      const initialSnapshot = createBestBrokersSnapshot({
        capturedAt: "2026-05-16T01:30:00.000Z",
        sourceStatus: "fallback-seed",
      });

      if (initialSnapshot.targets.length < 2) {
        throw new Error(
          `Expected at least 2 targets in seed snapshot, got ${initialSnapshot.targets.length}`,
        );
      }

      await insertSnapshot(db, initialSnapshot);

      for (const target of initialSnapshot.targets) {
        await insertBrokerTarget(db, target);
      }

      const { createMockRunnerEvents, materializeRunnerEvents } = await import("@/lib/runner");
      const firstMaterialized = materializeRunnerEvents(
        initialSnapshot.targets[0],
        createMockRunnerEvents(initialSnapshot.targets[0]),
      );

      const secondMaterialized = materializeRunnerEvents(
        initialSnapshot.targets[1],
        createMockRunnerEvents(initialSnapshot.targets[1]),
      );
      secondMaterialized.run.status = "completed";
      secondMaterialized.run.summary =
        "Reached profile stage in mock run; no defensive challenge encountered before stop point.";
      secondMaterialized.humanTasks = [];

      await insertRun(db, firstMaterialized.run);
      await insertRun(db, secondMaterialized.run);

      for (const step of firstMaterialized.steps) {
        await insertStep(db, step);
      }
      for (const step of secondMaterialized.steps) {
        await insertStep(db, step);
      }

      for (const artifact of firstMaterialized.artifacts) {
        await insertArtifact(db, artifact);
      }
      for (const artifact of secondMaterialized.artifacts) {
        await insertArtifact(db, artifact);
      }

      for (const task of firstMaterialized.humanTasks) {
        await insertHumanTask(db, task);
      }

      const changes: ChangeRecord[] = [
        {
          id: "change-cfd-fusion-markets",
          brokerId: "fusion-markets",
          brokerName: "Fusion Markets",
          changedArea: "BestBrokers CFD brokers",
          severity: "medium",
          analystDecision: "new",
          summary:
            "Initial CFD broker snapshot created from BestBrokers source seed. Awaiting live refresh confirmation.",
          createdAt: "2026-05-16T01:35:00.000Z",
        },
        {
          id: "change-kyc-fp-markets",
          brokerId: "fp-markets",
          brokerName: "FP Markets",
          currentRunId: secondMaterialized.run.id,
          changedArea: "Onboarding copy",
          severity: "low",
          analystDecision: "new",
          summary: "Mock run detected a profile-stage wording change candidate for analyst review.",
          createdAt: "2026-05-16T01:42:00.000Z",
        },
      ];

      for (const change of changes) {
        await insertChange(db, change);
      }
    });
  } catch (err) {
    console.error("Database seed failed:", err);
    throw new Error(`Database seed failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  return { seeded: true };
}
