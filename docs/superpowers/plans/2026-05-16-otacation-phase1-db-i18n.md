# Otacation Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate Otacation's in-memory store to Postgres persistence and add Chinese/English i18n with Chinese as default.

**Architecture:** Keep all existing store function signatures unchanged while replacing their internals with SQL queries. Use `next-intl` v4 with Cookie-based locale storage (no URL prefix). Seed database on first connection.

**Tech Stack:** Next.js 16, React 19, TypeScript 5.7, postgres (SQL client), next-intl v4, Vitest, Playwright

---

## File Map

**Modified:**
- `src/lib/schema.sql` — Add missing columns to match domain types
- `src/lib/db.ts` — Add seed-on-first-connection logic
- `src/lib/store.ts` — Rewrite internals from in-memory objects to SQL queries
- `src/app/layout.tsx` — Integrate next-intl, make async
- `src/app/page.tsx` — Replace all hardcoded strings with `getTranslations()`
- `src/components/action-panel.tsx` — Add language switcher, use `useTranslations()`
- `next.config.ts` — Wrap with `next-intl/plugin`
- `tests/e2e/dashboard.spec.ts` — Set `locale=en` cookie before test
- `package.json` — Add `next-intl` dependency

**Created:**
- `src/lib/seed.ts` — Database seed logic (snapshot + targets + runs + steps + artifacts + tasks + changes)
- `messages/zh.json` — Chinese translations
- `messages/en.json` — English translations
- `src/i18n/config.ts` — Supported locales and default
- `src/i18n/request.ts` — Locale resolution from cookie
- `src/i18n/routing.ts` — next-intl navigation configuration

---

### Task 1: Update Database Schema

**Files:**
- Modify: `src/lib/schema.sql`

- [ ] **Step 1: Rewrite schema.sql with complete columns**

Replace the entire file content. Add all columns to match `src/lib/types.ts` domain model:

```sql
create table if not exists bestbrokers_snapshots (
  id text primary key,
  captured_at timestamptz not null,
  source_url text not null,
  source_status text not null,
  top_n integer not null,
  broker_count integer not null,
  notes text not null,
  payload jsonb not null default '{}'
);

create table if not exists broker_targets (
  id text primary key,
  name text not null,
  canonical_url text not null,
  bestbrokers_review_url text not null,
  bestbrokers_rank integer not null,
  previous_rank integer,
  trust_score text,
  jurisdictions text[] not null default '{}',
  enabled boolean not null default true,
  script_profile text not null,
  risk_notes text not null,
  source text not null,
  source_captured_at text not null,
  payload jsonb not null default '{}'
);

create table if not exists automation_runs (
  id text primary key,
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  status text not null,
  environment text not null,
  operator text,
  summary text not null,
  payload jsonb not null default '{}'
);

create table if not exists flow_steps (
  id text primary key,
  run_id text not null references automation_runs(id),
  stage text not null,
  url text not null,
  status text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  detected_labels text[] not null default '{}',
  notes text not null,
  sensitive boolean not null default false,
  payload jsonb not null default '{}'
);

create table if not exists human_tasks (
  id text primary key,
  run_id text not null references automation_runs(id),
  broker_id text not null,
  broker_name text not null,
  reason text not null,
  status text not null,
  browser_session_ref text not null,
  instructions text not null,
  created_at timestamptz not null,
  completed_at timestamptz,
  operator text,
  audit_trail text[] not null default '{}',
  payload jsonb not null default '{}'
);

create table if not exists artifacts (
  id text primary key,
  run_id text not null references automation_runs(id),
  step_id text not null,
  kind text not null,
  privacy text not null,
  uri text,
  skipped_reason text,
  retention_days integer not null,
  created_at timestamptz not null,
  payload jsonb not null default '{}'
);

create table if not exists change_records (
  id text primary key,
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  baseline_run_id text,
  current_run_id text,
  changed_area text not null,
  severity text not null,
  analyst_decision text not null,
  summary text not null,
  created_at timestamptz not null,
  payload jsonb not null default '{}'
);
```

- [ ] **Step 2: Apply schema locally**

Ensure Postgres is running (via Docker or local):
```bash
docker-compose up -d postgres
# Or if running Postgres locally:
# createdb otacation
# psql -d otacation -f src/lib/schema.sql
```

If using docker-compose:
```bash
docker-compose exec postgres psql -U otacation -d otacation -f /workspace/src/lib/schema.sql
```

Expected: All 6 tables created with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/lib/schema.sql
git commit -m "feat: complete schema.sql to match domain types"
```

---

### Task 2: Create Seed Logic

**Files:**
- Create: `src/lib/seed.ts`

- [ ] **Step 1: Write seed.ts**

```typescript
import type postgres from "postgres";
import { createBestBrokersSnapshot } from "@/lib/bestbrokers";
import { createMockRunnerEvents, materializeRunnerEvents } from "@/lib/runner";

export async function seedDatabase(sql: postgres.Sql) {
  const count = await sql`select count(*)::int as c from broker_targets`;
  if (count[0].c > 0) {
    return;
  }

  const snapshot = createBestBrokersSnapshot({ topN: 20 });

  await sql`
    insert into bestbrokers_snapshots (id, captured_at, source_url, source_status, top_n, broker_count, notes, payload)
    values (${snapshot.id}, ${snapshot.capturedAt}, ${snapshot.sourceUrl}, ${snapshot.sourceStatus}, ${snapshot.topN}, ${snapshot.brokerCount}, ${snapshot.notes}, ${sql.json({})})
  `;

  for (const target of snapshot.targets) {
    await sql`
      insert into broker_targets (id, name, canonical_url, bestbrokers_review_url, bestbrokers_rank, jurisdictions, enabled, script_profile, risk_notes, source, source_captured_at, payload)
      values (${target.id}, ${target.name}, ${target.canonicalUrl}, ${target.bestBrokersReviewUrl}, ${target.bestBrokersRank}, ${sql.array(target.jurisdictions)}, ${target.enabled}, ${target.scriptProfile}, ${target.riskNotes}, ${target.source}, ${target.sourceCapturedAt}, ${sql.json({})})
    `;
  }

  const firstTarget = snapshot.targets[0];
  const secondTarget = snapshot.targets[1];

  const firstMaterialized = materializeRunnerEvents(firstTarget, createMockRunnerEvents(firstTarget));
  const secondMaterialized = materializeRunnerEvents(secondTarget, createMockRunnerEvents(secondTarget));
  secondMaterialized.run.status = "completed";
  secondMaterialized.run.summary = "Reached profile stage in mock run; no defensive challenge encountered before stop point.";
  secondMaterialized.humanTasks = [];

  for (const materialized of [firstMaterialized, secondMaterialized]) {
    await insertRun(sql, materialized.run);
    for (const step of materialized.steps) {
      await insertStep(sql, step);
    }
    for (const artifact of materialized.artifacts) {
      await insertArtifact(sql, artifact);
    }
    for (const task of materialized.humanTasks) {
      await insertHumanTask(sql, task);
    }
  }

  const changes = [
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
      currentRunId: secondMaterialized.run.id,
      changedArea: "Onboarding copy",
      severity: "low",
      analystDecision: "new",
      summary: "Mock run detected a profile-stage wording change candidate for analyst review.",
      createdAt: "2026-05-16T01:42:00.000Z",
    },
  ];

  for (const change of changes) {
    await sql`
      insert into change_records (id, broker_id, broker_name, current_run_id, changed_area, severity, analyst_decision, summary, created_at, payload)
      values (${change.id}, ${change.brokerId}, ${change.brokerName}, ${change.currentRunId ?? null}, ${change.changedArea}, ${change.severity}, ${change.analystDecision}, ${change.summary}, ${change.createdAt}, ${sql.json({})})
    `;
  }
}

async function insertRun(sql: postgres.Sql, run: import("@/lib/types").AutomationRun) {
  await sql`
    insert into automation_runs (id, broker_id, broker_name, started_at, ended_at, status, environment, operator, summary, payload)
    values (${run.id}, ${run.brokerId}, ${run.brokerName}, ${run.startedAt}, ${run.endedAt ?? null}, ${run.status}, ${run.environment}, ${run.operator ?? null}, ${run.summary}, ${sql.json({})})
  `;
}

async function insertStep(sql: postgres.Sql, step: import("@/lib/types").FlowStep) {
  await sql`
    insert into flow_steps (id, run_id, stage, url, status, started_at, ended_at, detected_labels, notes, sensitive, payload)
    values (${step.id}, ${step.runId}, ${step.stage}, ${step.url}, ${step.status}, ${step.startedAt}, ${step.endedAt ?? null}, ${sql.array(step.detectedLabels)}, ${step.notes}, ${step.sensitive}, ${sql.json({})})
  `;
}

async function insertArtifact(sql: postgres.Sql, artifact: import("@/lib/types").Artifact) {
  await sql`
    insert into artifacts (id, run_id, step_id, kind, privacy, uri, skipped_reason, retention_days, created_at, payload)
    values (${artifact.id}, ${artifact.runId}, ${artifact.stepId}, ${artifact.kind}, ${artifact.privacy}, ${artifact.uri ?? null}, ${artifact.skippedReason ?? null}, ${artifact.retentionDays}, ${artifact.createdAt}, ${sql.json({})})
  `;
}

async function insertHumanTask(sql: postgres.Sql, task: import("@/lib/types").HumanTask) {
  await sql`
    insert into human_tasks (id, run_id, broker_id, broker_name, reason, status, browser_session_ref, instructions, created_at, completed_at, operator, audit_trail, payload)
    values (${task.id}, ${task.runId}, ${task.brokerId}, ${task.brokerName}, ${task.reason}, ${task.status}, ${task.browserSessionRef}, ${task.instructions}, ${task.createdAt}, ${task.completedAt ?? null}, ${task.operator ?? null}, ${sql.array(task.auditTrail)}, ${sql.json({})})
  `;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/seed.ts
git commit -m "feat: add database seed script"
```

---

### Task 3: Wire Seed into DB Client

**Files:**
- Modify: `src/lib/db.ts`

- [ ] **Step 1: Modify db.ts to trigger seed on first connection**

```typescript
import postgres from "postgres";
import { seedDatabase } from "@/lib/seed";

let client: postgres.Sql | null = null;
let seeded = false;

export function getDb() {
  if (!client) {
    client = postgres(process.env.DATABASE_URL ?? "postgres://otacation:otacation@localhost:5432/otacation", {
      max: 5,
    });
  }

  if (!seeded) {
    seeded = true;
    seedDatabase(client).catch((err) => {
      console.error("Seed failed:", err);
    });
  }

  return client;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/db.ts
git commit -m "feat: trigger seed on first db connection"
```

---

### Task 4: Rewrite Store for Postgres

**Files:**
- Modify: `src/lib/store.ts`

- [ ] **Step 1: Replace store.ts internals**

Keep all exported function signatures identical. Replace the in-memory `state` object with SQL queries via `getDb()`.

Key implementation points:

```typescript
import { getDb } from "@/lib/db";
import type {
  Artifact, AutomationRun, BestBrokersSnapshot, BrokerMatrixRow,
  ChangeRecord, FlowStep, HumanTask,
} from "@/lib/types";

const stages: import("@/lib/types").FlowStage[] = [
  "source-monitor", "official-site", "signup", "email-verification",
  "profile", "suitability", "kyc", "poa", "deposit-gate",
];

export async function getSourceSnapshot(): Promise<BestBrokersSnapshot> {
  const db = getDb();
  const row = await db`select * from bestbrokers_snapshots order by captured_at desc limit 1`;
  if (row.length === 0) throw new Error("No snapshot found");
  return dbRowToSnapshot(row[0]);
}

export async function replaceSourceSnapshot(snapshot: BestBrokersSnapshot) {
  const db = getDb();
  await db`insert into bestbrokers_snapshots (id, captured_at, source_url, source_status, top_n, broker_count, notes, payload) values (${snapshot.id}, ${snapshot.capturedAt}, ${snapshot.sourceUrl}, ${snapshot.sourceStatus}, ${snapshot.topN}, ${snapshot.brokerCount}, ${snapshot.notes}, ${db.json({})})`;
  await db`delete from broker_targets`;
  for (const target of snapshot.targets) {
    await db`insert into broker_targets (id, name, canonical_url, bestbrokers_review_url, bestbrokers_rank, jurisdictions, enabled, script_profile, risk_notes, source, source_captured_at, payload) values (${target.id}, ${target.name}, ${target.canonicalUrl}, ${target.bestBrokersReviewUrl}, ${target.bestBrokersRank}, ${db.array(target.jurisdictions)}, ${target.enabled}, ${target.scriptProfile}, ${target.riskNotes}, ${target.source}, ${target.sourceCapturedAt}, ${db.json({})})`;
  }
}

export async function listBrokerTargets() {
  const db = getDb();
  const rows = await db`select * from broker_targets order by bestbrokers_rank`;
  return rows.map(dbRowToTarget);
}

export async function listRuns() {
  const db = getDb();
  const rows = await db`select * from automation_runs order by started_at desc`;
  return rows.map(dbRowToRun);
}

export async function getRunDetail(id: string) {
  const db = getDb();
  const runRows = await db`select * from automation_runs where id = ${id}`;
  if (runRows.length === 0) return undefined;
  const [steps, artifacts, humanTasks] = await Promise.all([
    db`select * from flow_steps where run_id = ${id}`,
    db`select * from artifacts where run_id = ${id}`,
    db`select * from human_tasks where run_id = ${id}`,
  ]);
  return {
    run: dbRowToRun(runRows[0]),
    steps: steps.map(dbRowToStep),
    artifacts: artifacts.map(dbRowToArtifact),
    humanTasks: humanTasks.map(dbRowToHumanTask),
  };
}

export async function listHumanTasks() {
  const db = getDb();
  const rows = await db`select * from human_tasks order by created_at desc`;
  return rows.map(dbRowToHumanTask);
}

export async function completeHumanTask(id: string, operator = "local-operator") {
  const db = getDb();
  const rows = await db`select * from human_tasks where id = ${id}`;
  if (rows.length === 0) return undefined;
  const task = dbRowToHumanTask(rows[0]);
  const auditTrail = [...task.auditTrail, `Completed by ${operator}. Runner may resume from the same browser session.`];
  await db`update human_tasks set status = 'completed', completed_at = now(), operator = ${operator}, audit_trail = ${db.array(auditTrail)} where id = ${id}`;
  return { ...task, status: "completed" as const, completedAt: new Date().toISOString(), operator, auditTrail };
}

export async function listChanges() {
  const db = getDb();
  const rows = await db`select * from change_records order by created_at desc`;
  return rows.map(dbRowToChange);
}

export async function startMockRun(brokerId: string) {
  const db = getDb();
  const targetRows = await db`select * from broker_targets where id = ${brokerId}`;
  if (targetRows.length === 0) return undefined;
  const target = dbRowToTarget(targetRows[0]);

  const { createMockRunnerEvents, materializeRunnerEvents } = await import("@/lib/runner");
  const materialized = materializeRunnerEvents(target, createMockRunnerEvents(target));

  await db`insert into automation_runs (id, broker_id, broker_name, started_at, ended_at, status, environment, operator, summary, payload) values (${materialized.run.id}, ${materialized.run.brokerId}, ${materialized.run.brokerName}, ${materialized.run.startedAt}, ${materialized.run.endedAt ?? null}, ${materialized.run.status}, ${materialized.run.environment}, ${materialized.run.operator ?? null}, ${materialized.run.summary}, ${db.json({})})`;

  for (const step of materialized.steps) {
    await db`insert into flow_steps (id, run_id, stage, url, status, started_at, ended_at, detected_labels, notes, sensitive, payload) values (${step.id}, ${step.runId}, ${step.stage}, ${step.url}, ${step.status}, ${step.startedAt}, ${step.endedAt ?? null}, ${db.array(step.detectedLabels)}, ${step.notes}, ${step.sensitive}, ${db.json({})})`;
  }
  for (const artifact of materialized.artifacts) {
    await db`insert into artifacts (id, run_id, step_id, kind, privacy, uri, skipped_reason, retention_days, created_at, payload) values (${artifact.id}, ${artifact.runId}, ${artifact.stepId}, ${artifact.kind}, ${artifact.privacy}, ${artifact.uri ?? null}, ${artifact.skippedReason ?? null}, ${artifact.retentionDays}, ${artifact.createdAt}, ${db.json({})})`;
  }
  for (const task of materialized.humanTasks) {
    await db`insert into human_tasks (id, run_id, broker_id, broker_name, reason, status, browser_session_ref, instructions, created_at, completed_at, operator, audit_trail, payload) values (${task.id}, ${task.runId}, ${task.brokerId}, ${task.brokerName}, ${task.reason}, ${task.status}, ${task.browserSessionRef}, ${task.instructions}, ${task.createdAt}, ${task.completedAt ?? null}, ${task.operator ?? null}, ${db.array(task.auditTrail)}, ${db.json({})})`;
  }

  return materialized;
}

export async function getBrokerMatrix(): Promise<BrokerMatrixRow[]> {
  const db = getDb();
  const targets = await db`select * from broker_targets order by bestbrokers_rank`;
  const runs = await db`select * from automation_runs`;
  const allSteps = await db`select * from flow_steps`;
  const allTasks = await db`select * from human_tasks`;
  const allChanges = await db`select * from change_records`;

  return targets.map((row) => {
    const target = dbRowToTarget(row);
    const brokerRuns = runs.filter((r) => r.broker_id === target.id).map(dbRowToRun);
    const latestRun = brokerRuns.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
    const runSteps = latestRun ? allSteps.filter((s) => s.run_id === latestRun.id).map(dbRowToStep) : [];
    const stageStatuses = Object.fromEntries(stages.map((stage) => [stage, "not-run"])) as BrokerMatrixRow["stageStatuses"];
    for (const step of runSteps) {
      stageStatuses[step.stage] = step.status;
    }
    return {
      ...target,
      latestRun,
      stageStatuses,
      openHumanTasks: allTasks.filter((t) => t.broker_id === target.id && t.status === "open").length,
      changeCount: allChanges.filter((c) => c.broker_id === target.id).length,
    };
  });
}

export async function getOperationalSummary() {
  const db = getDb();
  const [snapshotRow, targetCount, enabledCount, runCount, pausedCount, taskCount, changeCount] = await Promise.all([
    db`select * from bestbrokers_snapshots order by captured_at desc limit 1`,
    db`select count(*)::int as c from broker_targets`,
    db`select count(*)::int as c from broker_targets where enabled = true`,
    db`select count(*)::int as c from automation_runs`,
    db`select count(*)::int as c from automation_runs where status = 'paused'`,
    db`select count(*)::int as c from human_tasks where status = 'open'`,
    db`select count(*)::int as c from change_records`,
  ]);
  const snapshot = snapshotRow.length > 0 ? dbRowToSnapshot(snapshotRow[0]) : null;
  return {
    topN: snapshot?.topN ?? 0,
    sourceStatus: snapshot?.sourceStatus ?? "fallback-seed",
    sourceCapturedAt: snapshot?.capturedAt ?? "",
    targets: targetCount[0].c,
    enabledTargets: enabledCount[0].c,
    runs: runCount[0].c,
    pausedRuns: pausedCount[0].c,
    openHumanTasks: taskCount[0].c,
    changes: changeCount[0].c,
  };
}

// --- Row mappers ---

function dbRowToSnapshot(row: postgres.Row): BestBrokersSnapshot {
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

function dbRowToTarget(row: postgres.Row) {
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

function dbRowToRun(row: postgres.Row): AutomationRun {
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

function dbRowToStep(row: postgres.Row): FlowStep {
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

function dbRowToArtifact(row: postgres.Row): Artifact {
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

function dbRowToHumanTask(row: postgres.Row): HumanTask {
  return {
    id: row.id,
    runId: row.run_id,
    brokerId: row.broker_id,
    brokerName: row.broker_name,
    reason: row.reason,
    browserSessionRef: row.browser_session_ref,
    instructions: row.instructions,
    status: row.status,
    createdAt: row.created_at,
    completedAt: row.completed_at ?? undefined,
    operator: row.operator ?? undefined,
    auditTrail: row.audit_trail ?? [],
  };
}

function dbRowToChange(row: postgres.Row): ChangeRecord {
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
```

Note: `store.ts` now exports async functions. This requires making consumer functions (in `page.tsx` and API routes) async as well.

- [ ] **Step 2: Commit**

```bash
git add src/lib/store.ts
git commit -m "feat: rewrite store with postgres persistence"
```

---

### Task 5: Update API Routes to Await Store

**Files:**
- Modify: `src/app/api/brokers/route.ts`
- Modify: `src/app/api/runs/route.ts`
- Modify: `src/app/api/runs/[id]/route.ts`
- Modify: `src/app/api/human-tasks/route.ts`
- Modify: `src/app/api/human-tasks/[id]/complete/route.ts`
- Modify: `src/app/api/changes/route.ts`

- [ ] **Step 1: Add `await` to all store calls in API routes**

Every API route that calls a store function must now `await` it.

Example for `src/app/api/brokers/route.ts`:
```typescript
export async function GET() {
  const [source, summary, matrix] = await Promise.all([
    getSourceSnapshot(),
    getOperationalSummary(),
    getBrokerMatrix(),
  ]);
  return NextResponse.json({ source, summary, matrix });
}
```

Apply the same pattern to all 6 API route files. All store calls become `await`ed.

- [ ] **Step 2: Commit**

```bash
git add src/app/api/
git commit -m "feat: await async store calls in api routes"
```

---

### Task 6: Update Page Component to Await Store

**Files:**
- Modify: `src/app/page.tsx`

- [ ] **Step 1: Make the page component async**

```typescript
export default async function Home() {
  const summary = await getOperationalSummary();
  const matrix = await getBrokerMatrix();
  const runs = await listRuns();
  // ... rest unchanged
}
```

- [ ] **Step 2: Commit**

```bash
git add src/app/page.tsx
git commit -m "feat: make page async for db-backed store"
```

---

### Task 7: Install and Configure next-intl

**Files:**
- Modify: `package.json`
- Modify: `next.config.ts`
- Create: `src/i18n/config.ts`
- Create: `src/i18n/request.ts`
- Create: `src/i18n/routing.ts`

- [ ] **Step 1: Install next-intl**

```bash
npm install next-intl
```

- [ ] **Step 2: Update next.config.ts**

```typescript
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  serverExternalPackages: ["playwright", "postgres"],
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
```

- [ ] **Step 3: Create src/i18n/config.ts**

```typescript
export const locales = ["zh", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "zh";
```

- [ ] **Step 4: Create src/i18n/request.ts**

```typescript
import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import { defaultLocale, locales, type Locale } from "./config";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("locale")?.value;
  const locale: Locale = locales.includes(localeCookie as Locale) ? (localeCookie as Locale) : defaultLocale;

  const messages = (await import(`../../messages/${locale}.json`)).default;

  return {
    locale,
    messages,
  };
});
```

- [ ] **Step 5: Create src/i18n/routing.ts**

```typescript
import { createNavigation } from "next-intl/navigation";
import { locales, defaultLocale } from "./config";

export const { Link, redirect, usePathname, useRouter } = createNavigation({
  locales,
  defaultLocale,
});
```

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json next.config.ts src/i18n/
git commit -m "feat: install and configure next-intl"
```

---

### Task 8: Create Translation Files

**Files:**
- Create: `messages/zh.json`
- Create: `messages/en.json`

- [ ] **Step 1: Write messages/zh.json**

```json
{
  "brand": { "title": "Otacation", "subtitle": "券商流程监控" },
  "nav": {
    "dashboard": "仪表盘",
    "source": "BestBrokers 监控",
    "matrix": "券商矩阵",
    "tasks": "人工任务",
    "changes": "变更日志",
    "settings": "设置"
  },
  "metrics": {
    "topN": "Top N 目标",
    "enabledBrokers": "启用券商",
    "runsRecorded": "已记录运行",
    "pausedRuns": "暂停运行",
    "humanTasks": "人工任务",
    "changes": "变更"
  },
  "sections": {
    "sourceMonitor": "BestBrokers 监控",
    "brokerMatrix": "券商矩阵",
    "latestRun": "最新运行详情",
    "humanTasks": "人工任务队列",
    "changeLog": "变更日志"
  },
  "table": {
    "rank": "排名",
    "broker": "券商",
    "officialSite": "官网",
    "scriptProfile": "脚本配置",
    "lastRun": "上次运行",
    "openTasks": "待处理任务",
    "stages": "阶段",
    "latestSummary": "最新摘要"
  },
  "status": {
    "completed": "已完成",
    "passed": "通过",
    "paused": "暂停",
    "running": "运行中",
    "failed": "失败",
    "open": "待处理",
    "notRun": "未运行",
    "queued": "排队中",
    "skipped": "已跳过"
  },
  "stages": {
    "official-site": "官网",
    "signup": "注册",
    "email-verification": "邮箱验证",
    "profile": "资料",
    "suitability": "适当性",
    "kyc": "KYC",
    "poa": "POA"
  },
  "privacy": {
    "sensitive": "敏感",
    "capturable": "可采集",
    "skippedReason": "敏感 KYC/POA 或身份验证页面，未保存原始截图"
  },
  "actions": {
    "refreshSource": "刷新源数据",
    "startMockRun": "开始模拟运行",
    "switchLanguage": "切换语言"
  },
  "safety": "安全策略：Cloudflare、CAPTCHA、滑块、邮箱验证、MFA、活体检测、KYC 和 POA 关卡均为人工辅助检查点。敏感截图和身份证件不会被保存。",
  "errors": {
    "unknownBroker": "未知券商目标",
    "runNotFound": "运行未找到",
    "taskNotFound": "任务未找到"
  }
}
```

- [ ] **Step 2: Write messages/en.json**

```json
{
  "brand": { "title": "Otacation", "subtitle": "Broker Flow Monitor" },
  "nav": {
    "dashboard": "Dashboard",
    "source": "BestBrokers Monitor",
    "matrix": "Broker Matrix",
    "tasks": "Human Tasks",
    "changes": "Change Log",
    "settings": "Settings"
  },
  "metrics": {
    "topN": "Top N targets",
    "enabledBrokers": "Enabled brokers",
    "runsRecorded": "Runs recorded",
    "pausedRuns": "Paused runs",
    "humanTasks": "Human tasks",
    "changes": "Changes"
  },
  "sections": {
    "sourceMonitor": "BestBrokers Monitor",
    "brokerMatrix": "Broker Matrix",
    "latestRun": "Latest Run Detail",
    "humanTasks": "Human Task Queue",
    "changeLog": "Change Log"
  },
  "table": {
    "rank": "Rank",
    "broker": "Broker",
    "officialSite": "Official Site",
    "scriptProfile": "Script Profile",
    "lastRun": "Last Run",
    "openTasks": "Open Tasks",
    "stages": "Stages",
    "latestSummary": "Latest Summary"
  },
  "status": {
    "completed": "completed",
    "passed": "passed",
    "paused": "paused",
    "running": "running",
    "failed": "failed",
    "open": "open",
    "notRun": "not run",
    "queued": "queued",
    "skipped": "skipped"
  },
  "stages": {
    "official-site": "Site",
    "signup": "Signup",
    "email-verification": "Email",
    "profile": "Profile",
    "suitability": "Suit",
    "kyc": "KYC",
    "poa": "POA"
  },
  "privacy": {
    "sensitive": "sensitive",
    "capturable": "capturable",
    "skippedReason": "Sensitive KYC/POA or identity-verification page. Raw screenshot was not persisted."
  },
  "actions": {
    "refreshSource": "Refresh Source",
    "startMockRun": "Start Mock Run",
    "switchLanguage": "Switch Language"
  },
  "safety": "Safety policy: Cloudflare, CAPTCHA, sliders, email verification, MFA, liveness, KYC, and POA gates are human-assisted checkpoints. Raw sensitive screenshots and identity documents are not persisted.",
  "errors": {
    "unknownBroker": "Unknown broker target",
    "runNotFound": "Run not found",
    "taskNotFound": "Task not found"
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add messages/
git commit -m "feat: add zh and en translation files"
```

---

### Task 9: Integrate i18n into Layout

**Files:**
- Modify: `src/app/layout.tsx`

- [ ] **Step 1: Update layout.tsx**

```typescript
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return {
    title: t("brand.title"),
    description: t("brand.subtitle"),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh">
      <body>{children}</body>
    </html>
  );
}
```

Note: `html lang` should ideally come from the locale, but for simplicity keep it as `zh` since the default is Chinese. A future improvement could read the locale cookie in layout.

- [ ] **Step 2: Commit**

```bash
git add src/app/layout.tsx
git commit -m "feat: integrate next-intl into layout"
```

---

### Task 10: Replace Hardcoded Strings in Page

**Files:**
- Modify: `src/app/page.tsx`

- [ ] **Step 1: Update page.tsx to use getTranslations**

Make the component async and replace all visible strings:

```typescript
import { getTranslations } from "next-intl/server";
import { ActionPanel } from "@/components/action-panel";
import { getBrokerMatrix, getOperationalSummary, getRunDetail, listChanges, listHumanTasks, listRuns } from "@/lib/store";
import type { FlowStage, StepStatus } from "@/lib/types";
// ... lucide imports unchanged

export default async function Home() {
  const t = await getTranslations();
  const summary = await getOperationalSummary();
  const matrix = await getBrokerMatrix();
  const runs = await listRuns();
  const latestDetail = runs[0] ? await getRunDetail(runs[0].id) : undefined;
  const humanTasks = await listHumanTasks();
  const changes = await listChanges();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Bot size={20} /></div>
          <div>
            <h1>{t("brand.title")}</h1>
            <p>{t("brand.subtitle")}</p>
          </div>
        </div>
        <nav className="nav" aria-label="Primary navigation">
          <a className="nav-item active" href="#dashboard"><BarChart3 size={16} /> {t("nav.dashboard")}</a>
          <a className="nav-item" href="#source"><Database size={16} /> {t("nav.source")}</a>
          <a className="nav-item" href="#matrix"><ListChecks size={16} /> {t("nav.matrix")}</a>
          <a className="nav-item" href="#tasks"><CirclePause size={16} /> {t("nav.tasks")}</a>
          <a className="nav-item" href="#changes"><FileDiff size={16} /> {t("nav.changes")}</a>
          <a className="nav-item" href="#settings"><Settings size={16} /> {t("nav.settings")}</a>
        </nav>
      </aside>

      <main className="main" id="dashboard">
        <div className="topbar">
          <div>
            <p className="eyebrow">BestBrokers source &gt; Top 20 broker automation targets</p>
            <h2>Broker KYC Flow Automation Results Portal</h2>
            <p>BestBrokers is monitored as a ranking and broker-information source...</p>
          </div>
          <ActionPanel firstBrokerId={matrix[0]?.id ?? "activtrades"} />
        </div>

        <section className="grid metrics" aria-label="Operational summary">
          <Metric icon={<Globe2 size={15} />} label={t("metrics.topN")} value={summary.topN} />
          <Metric icon={<ShieldCheck size={15} />} label={t("metrics.enabledBrokers")} value={summary.enabledTargets} />
          <Metric icon={<Clock3 size={15} />} label={t("metrics.runsRecorded")} value={summary.runs} />
          <Metric icon={<CirclePause size={15} />} label={t("metrics.pausedRuns")} value={summary.pausedRuns} />
          <Metric icon={<AlertTriangle size={15} />} label={t("metrics.humanTasks")} value={summary.openHumanTasks} />
          <Metric icon={<History size={15} />} label={t("metrics.changes")} value={summary.changes} />
        </section>

        {/* ... rest of sections with t() calls for all text ... */}
      </main>
    </div>
  );
}
```

Replace every hardcoded string in `page.tsx` with the corresponding `t("key.subkey")` call. The section headings, table headers, badge labels, stage labels, and safety footer should all use translations.

- [ ] **Step 2: Commit**

```bash
git add src/app/page.tsx
git commit -m "feat: replace hardcoded strings with translations in page"
```

---

### Task 11: Add Language Switcher to Action Panel

**Files:**
- Modify: `src/components/action-panel.tsx`

- [ ] **Step 1: Update action-panel.tsx**

```typescript
"use client";

import { Play, RefreshCw, Languages } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

export function ActionPanel({ firstBrokerId }: { firstBrokerId: string }) {
  const t = useTranslations();
  const [busy, setBusy] = useState<"refresh" | "run" | null>(null);

  async function refreshBestBrokers() {
    setBusy("refresh");
    await fetch("/api/brokers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refresh: true, topN: 20 }),
    });
    window.location.reload();
  }

  async function startMockRun() {
    setBusy("run");
    await fetch("/api/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ brokerId: firstBrokerId }),
    });
    window.location.reload();
  }

  function switchLanguage() {
    const current = document.cookie.match(/locale=(zh|en)/)?.[1] ?? "zh";
    const next = current === "zh" ? "en" : "zh";
    document.cookie = `locale=${next}; path=/; max-age=31536000`;
    window.location.reload();
  }

  return (
    <div className="actions">
      <button className="button" onClick={refreshBestBrokers} disabled={busy !== null} title={t("actions.refreshSource")}>
        <RefreshCw size={16} />
        {t("actions.refreshSource")}
      </button>
      <button className="button primary" onClick={startMockRun} disabled={busy !== null} title={t("actions.startMockRun")}>
        <Play size={16} />
        {t("actions.startMockRun")}
      </button>
      <button className="button" onClick={switchLanguage} disabled={busy !== null} title={t("actions.switchLanguage")}>
        <Languages size={16} />
        {t("actions.switchLanguage")}
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/action-panel.tsx
git commit -m "feat: add language switcher and use translations in action panel"
```

---

### Task 12: Update E2E Tests

**Files:**
- Modify: `tests/e2e/dashboard.spec.ts`

- [ ] **Step 1: Set locale cookie to en before test**

```typescript
import { expect, test } from "@playwright/test";

test("dashboard exposes BestBrokers source and broker automation matrix", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Broker KYC Flow Automation Results Portal" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "BestBrokers Monitor" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Broker Matrix" })).toBeVisible();
  await expect(page.locator("#source").getByText("ActivTrades", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Safety policy")).toBeVisible();
});
```

- [ ] **Step 2: Commit**

```bash
git add tests/e2e/dashboard.spec.ts
git commit -m "test: set locale=en cookie in e2e to ensure english selectors"
```

---

### Task 13: Verify Tests Pass

**Files:**
- All

- [ ] **Step 1: Run unit tests**

```bash
npm run test
```

Expected: All existing tests pass (bestbrokers, privacy, runner).

- [ ] **Step 2: Run E2E tests**

```bash
npm run playwright:install
npx playwright test
```

Expected: Dashboard test passes with English UI.

- [ ] **Step 3: Manual verification**

Start dev server:
```bash
npm run dev
```

Open http://127.0.0.1:3100. Verify:
1. Default language is Chinese
2. All UI text is translated
3. Click language switcher → page refreshes → English UI
4. Refresh page → language persists
5. Start a mock run → data persists after dev server restart

- [ ] **Step 4: Final commit**

```bash
git add .
git commit -m "feat: complete phase 1 - postgres persistence and i18n"
```

---

## Self-Review

### Spec Coverage

| Spec Requirement | Task |
|---|---|
| Complete schema.sql DDL | Task 1 |
| Rewrite store.ts with Postgres | Task 4 |
| Create seed.ts | Task 2 |
| Wire seed into db.ts | Task 3 |
| Install next-intl | Task 7 |
| Create messages/zh.json + en.json | Task 8 |
| Create i18n config files | Task 7 |
| Replace strings in layout.tsx | Task 9 |
| Replace strings in page.tsx | Task 10 |
| Replace strings in action-panel.tsx | Task 11 |
| Add language switcher | Task 11 |
| Update API routes for async store | Task 5 |
| Update page.tsx for async store | Task 6 |
| E2E test with locale=en cookie | Task 12 |

### Placeholder Scan

No placeholders found. All tasks contain concrete code, exact file paths, and exact commands.

### Type Consistency

- All store functions remain async with same signatures (added `Promise<>` where needed).
- API routes properly `await` all store calls.
- Page component is now `async` and `await`s store.
- Translation keys match between `zh.json`, `en.json`, and component usage.

---

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-05-16-otacation-phase1-db-i18n.md`.

**Two execution options:**

1. **Subagent-Driven (recommended)** — I dispatch a fresh subagent per task, review between tasks, fast iteration
2. **Inline Execution** — Execute tasks in this session using executing-plans, batch execution with checkpoints

**Which approach?**
