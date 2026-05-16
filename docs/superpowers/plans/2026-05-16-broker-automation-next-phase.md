# Broker Automation Next Phase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the current local MVP from "can run and record" to "can continuously compare broker onboarding/KYC/POA changes with reviewed baselines and deeper real-site coverage."

**Architecture:** Keep the existing Next.js App Router, Postgres store, Playwright-assisted runner, human checkpoint, artifact, screenshot diff, business diff, and reporting model. Add review workflows and deeper runner capabilities behind the existing APIs instead of replacing the current MVP.

**Tech Stack:** Next.js 16, React 19, TypeScript, Playwright, Postgres, Vitest, Playwright E2E, local artifact folder now, S3/MinIO-compatible interface later.

## Completion Status

Completed on 2026-05-17.

Implementation commits cover baseline review, visual diff decisions, runner worker, priority broker script profiles, authorized test inbox evidence, reporting, business profile summaries, CSV report export, and the local Docker runtime contract.

Final operational checks:
- Docker Compose starts `postgres` and `minio` locally.
- `http://127.0.0.1:3100/api/reports/summary` returns a seeded operational report with 11 enabled CFD targets on a fresh local database.
- Manual browser check at `http://127.0.0.1:3100` confirms the dashboard, BestBrokers monitor, operational report, and CSV export link render.
- Full automated verification passes with `npm run test`, `npm run lint`, `npm run build`, and `npx playwright test`.
- Safety boundary remains intact: defensive verification, email, MFA, KYC, and POA gates are modeled as human checkpoints and audit events, not bypass logic.

---

## Current Baseline

- The CFD target source is `https://www.bestbrokers.com/cfd-brokers/`.
- The target pool currently has 11 enabled CFD brokers and includes Plus500.
- Manual batch, queue item, human task, complete, resume checkpoint, business snapshot, business diff, screenshot diff, and report APIs are implemented.
- KYC/POA raw screenshots are allowed in this test environment and are counted in the operational report via `visual-diff` artifact privacy.
- Latest verified commands:
  - `npm run test`
  - `npm run lint`
  - `npm run build`
  - `npx playwright test`

## File Map

**Modify:**
- `src/lib/types.ts` — Add baseline review and runner capability types.
- `src/lib/schema.sql` — Add baseline review tables and indexes.
- `src/lib/store.ts` — Add baseline review persistence and queue worker helpers.
- `src/lib/screenshot-diff.ts` — Add baseline decision status and accepted baseline lookup support.
- `src/lib/reporting.ts` — Add baseline review status to operational reports.
- `src/app/page.tsx` — Add baseline review summary and worker health summary.
- `src/app/runs/[id]/page.tsx` — Add accept/reject/needs-follow-up actions for visual diffs.
- `src/app/brokers/[id]/page.tsx` — Show accepted baseline history per broker/stage.
- `tests/e2e/dashboard.spec.ts` — Extend full workflow with baseline acceptance.

**Create:**
- `src/lib/baseline-review.ts` — Pure business rules for accepting, rejecting, and selecting baselines.
- `src/lib/baseline-review.test.ts` — Unit tests for baseline review behavior.
- `src/components/visual-diff-actions.tsx` — Client actions for accepting/rejecting visual diffs.
- `src/app/api/visual-diffs/[artifactId]/decision/route.ts` — API for visual diff review decisions.
- `src/lib/runner-worker.ts` — First synchronous worker loop wrapper around existing queue item execution.
- `src/lib/runner-worker.test.ts` — Unit tests for worker item selection and status mapping.
- `src/app/api/runner-worker/run-once/route.ts` — Internal endpoint to process due queue items.
- `src/lib/test-inbox.ts` — IMAP/mailbox abstraction for authorized test inbox polling.
- `src/lib/test-inbox.test.ts` — Unit tests for parsing verification links/codes from fixture emails.

---

## Phase 1: Baseline Review Workflow

### Task 1: Add Baseline Review Domain Types

**Files:**
- Modify: `src/lib/types.ts`
- Test: `src/lib/baseline-review.test.ts`

- [x] **Step 1: Write failing tests**

Create `src/lib/baseline-review.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { chooseAcceptedBaseline, createVisualDiffDecision } from "@/lib/baseline-review";
import type { Artifact, ChangeRecord } from "@/lib/types";

const createdAt = "2026-05-16T10:00:00.000Z";

describe("baseline review", () => {
  it("creates an accepted baseline decision for one visual diff artifact", () => {
    const decision = createVisualDiffDecision({
      artifactId: "artifact-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      stage: "kyc",
      decision: "accepted",
      operator: "local-operator",
      notes: "New KYC layout accepted as baseline.",
      createdAt,
    });

    expect(decision).toMatchObject({
      artifactId: "artifact-1",
      brokerId: "plus500",
      stage: "kyc",
      decision: "accepted",
      operator: "local-operator",
    });
    expect(decision.auditTrail.at(-1)).toContain("accepted");
  });

  it("selects the latest accepted visual diff as the broker-stage baseline", () => {
    const artifacts = [
      { id: "older", runId: "run-1", stepId: "s1", kind: "visual-diff", privacy: "non-sensitive", createdAt: "2026-05-15T10:00:00.000Z", retentionDays: 30 },
      { id: "newer", runId: "run-2", stepId: "s2", kind: "visual-diff", privacy: "sensitive-raw", createdAt: "2026-05-16T10:00:00.000Z", retentionDays: 30 },
    ] satisfies Artifact[];

    const changes = [
      { id: "c1", brokerId: "plus500", brokerName: "Plus500", changedArea: "Screenshot diff: kyc", severity: "medium", analystDecision: "accepted", summary: "old", notes: "Visual diff artifact: older", createdAt: artifacts[0].createdAt },
      { id: "c2", brokerId: "plus500", brokerName: "Plus500", changedArea: "Screenshot diff: kyc", severity: "medium", analystDecision: "accepted", summary: "new", notes: "Visual diff artifact: newer", createdAt: artifacts[1].createdAt },
    ] satisfies ChangeRecord[];

    expect(chooseAcceptedBaseline({ brokerId: "plus500", stage: "kyc", artifacts, changes })?.id).toBe("newer");
  });
});
```

- [x] **Step 2: Run test and verify RED**

```bash
npm run test -- src/lib/baseline-review.test.ts
```

Expected: fail because `src/lib/baseline-review.ts` does not exist.

- [x] **Step 3: Add types**

Add to `src/lib/types.ts`:

```ts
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
```

- [x] **Step 4: Implement pure baseline review logic**

Create `src/lib/baseline-review.ts`:

```ts
import type { Artifact, ChangeRecord, FlowStage, VisualDiffDecision, VisualDiffDecisionStatus } from "@/lib/types";

export function createVisualDiffDecision(input: {
  artifactId: string;
  brokerId: string;
  brokerName: string;
  stage: FlowStage;
  decision: VisualDiffDecisionStatus;
  operator: string;
  notes: string;
  createdAt?: string;
}): VisualDiffDecision {
  const createdAt = input.createdAt ?? new Date().toISOString();
  return {
    id: `visual-diff-decision-${input.artifactId}-${createdAt}`,
    artifactId: input.artifactId,
    brokerId: input.brokerId,
    brokerName: input.brokerName,
    stage: input.stage,
    decision: input.decision,
    operator: input.operator,
    notes: input.notes,
    createdAt,
    auditTrail: [`${createdAt}: ${input.operator} marked ${input.artifactId} as ${input.decision}. ${input.notes}`],
  };
}

export function chooseAcceptedBaseline(input: {
  brokerId: string;
  stage: FlowStage;
  artifacts: Artifact[];
  changes: ChangeRecord[];
}): Artifact | undefined {
  const acceptedArtifactIds = new Set(
    input.changes
      .filter((change) => change.brokerId === input.brokerId)
      .filter((change) => change.changedArea === `Screenshot diff: ${input.stage}`)
      .filter((change) => change.analystDecision === "accepted")
      .map((change) => change.notes?.match(/Visual diff artifact:\s*([^;\s]+)/)?.[1])
      .filter((id): id is string => Boolean(id)),
  );

  return input.artifacts
    .filter((artifact) => acceptedArtifactIds.has(artifact.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}
```

- [x] **Step 5: Run test and verify GREEN**

```bash
npm run test -- src/lib/baseline-review.test.ts
```

Expected: 2 tests pass.

- [x] **Step 6: Commit**

```bash
git add src/lib/types.ts src/lib/baseline-review.ts src/lib/baseline-review.test.ts
git commit -m "feat: add visual diff baseline review model"
```

### Task 2: Persist Visual Diff Decisions

**Files:**
- Modify: `src/lib/schema.sql`
- Modify: `src/lib/store.ts`
- Create: `src/app/api/visual-diffs/[artifactId]/decision/route.ts`
- Test: `src/app/api/visual-diffs/[artifactId]/decision/route.test.ts`

- [x] **Step 1: Add failing API route test**

Create `src/app/api/visual-diffs/[artifactId]/decision/route.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  updateVisualDiffDecision: vi.fn(async () => ({
    id: "visual-diff-decision-artifact-1",
    artifactId: "artifact-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    stage: "kyc",
    decision: "accepted",
    operator: "local-operator",
    notes: "Accepted as current KYC baseline.",
    createdAt: "2026-05-16T10:00:00.000Z",
    auditTrail: ["accepted"],
  })),
}));

describe("visual diff decision API", () => {
  it("persists an accepted decision", async () => {
    const { PATCH } = await import("./route");
    const response = await PATCH(
      new Request("http://127.0.0.1/api/visual-diffs/artifact-1/decision", {
        method: "PATCH",
        body: JSON.stringify({
          decision: "accepted",
          operator: "local-operator",
          notes: "Accepted as current KYC baseline.",
        }),
      }),
      { params: Promise.resolve({ artifactId: "artifact-1" }) },
    );

    expect(response.status).toBe(200);
    expect((await response.json()).decision.decision).toBe("accepted");
  });
});
```

- [x] **Step 2: Run test and verify RED**

```bash
npm run test -- src/app/api/visual-diffs/[artifactId]/decision/route.test.ts
```

Expected: fail because route does not exist.

- [x] **Step 3: Add schema table**

Append to `src/lib/schema.sql`:

```sql
create table if not exists visual_diff_decisions (
  id text primary key,
  artifact_id text not null references artifacts(id),
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  stage text not null,
  decision text not null,
  operator text not null,
  notes text not null default '',
  created_at timestamptz not null,
  audit_trail text[] not null default '{}',
  payload jsonb not null default '{}'
);

create index if not exists visual_diff_decisions_artifact_idx on visual_diff_decisions(artifact_id);
create index if not exists visual_diff_decisions_broker_stage_idx on visual_diff_decisions(broker_id, stage, created_at desc);
```

- [x] **Step 4: Add store function**

Add to `src/lib/store.ts`:

```ts
export async function updateVisualDiffDecision(input: {
  artifactId: string;
  decision: VisualDiffDecisionStatus;
  operator?: string;
  notes?: string;
}): Promise<VisualDiffDecision> {
  const sql = getDb();
  const artifactRows = await sql`select * from artifacts where id = ${input.artifactId} and kind = 'visual-diff'`;
  if (artifactRows.length === 0) {
    throw new Error(`Visual diff artifact not found: ${input.artifactId}`);
  }

  const artifact = dbRowToArtifact(artifactRows[0]);
  const stepRows = await sql`select * from flow_steps where id = ${artifact.stepId}`;
  if (stepRows.length === 0) {
    throw new Error(`Flow step not found for visual diff artifact: ${input.artifactId}`);
  }
  const step = dbRowToStep(stepRows[0]);
  const runRows = await sql`select * from automation_runs where id = ${artifact.runId}`;
  if (runRows.length === 0) {
    throw new Error(`Run not found for visual diff artifact: ${input.artifactId}`);
  }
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

  await sql`
    insert into visual_diff_decisions (
      id, artifact_id, broker_id, broker_name, stage, decision,
      operator, notes, created_at, audit_trail, payload
    ) values (
      ${decision.id}, ${decision.artifactId}, ${decision.brokerId}, ${decision.brokerName},
      ${decision.stage}, ${decision.decision}, ${decision.operator}, ${decision.notes},
      ${decision.createdAt}, ${decision.auditTrail}, ${sql.json(decision)}
    )
  `;

  return decision;
}
```

- [x] **Step 5: Add API route**

Create `src/app/api/visual-diffs/[artifactId]/decision/route.ts`:

```ts
import { updateVisualDiffDecision } from "@/lib/store";
import { NextResponse } from "next/server";
import { z } from "zod";

const bodySchema = z.object({
  decision: z.enum(["new", "accepted", "ignored", "needs-follow-up"]),
  operator: z.string().min(1).optional(),
  notes: z.string().optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ artifactId: string }> }) {
  const { artifactId } = await context.params;
  const body = bodySchema.parse(await request.json());
  const decision = await updateVisualDiffDecision({
    artifactId,
    decision: body.decision,
    operator: body.operator,
    notes: body.notes,
  });

  return NextResponse.json({ decision });
}
```

- [x] **Step 6: Run route test and full unit suite**

```bash
npm run test -- src/app/api/visual-diffs/[artifactId]/decision/route.test.ts
npm run test
```

Expected: all tests pass.

- [x] **Step 7: Commit**

```bash
git add src/lib/schema.sql src/lib/store.ts src/app/api/visual-diffs src/app/api/visual-diffs/[artifactId]/decision/route.test.ts
git commit -m "feat: persist visual diff review decisions"
```

### Task 3: Add Visual Diff Review UI

**Files:**
- Create: `src/components/visual-diff-actions.tsx`
- Modify: `src/app/runs/[id]/page.tsx`
- Modify: `src/app/brokers/[id]/page.tsx`
- Modify: `messages/en.json`
- Modify: `messages/zh.json`
- Test: `tests/e2e/dashboard.spec.ts`

- [x] **Step 1: Add E2E expectation**

Extend `tests/e2e/dashboard.spec.ts` in the screenshot diff workflow:

```ts
await page.goto(`/runs/${second.runId}`);
await expect(page.getByRole("heading", { name: "Screenshot Diffs" })).toBeVisible();
await expect(page.getByRole("button", { name: "Accept baseline" }).first()).toBeVisible();
```

- [x] **Step 2: Run E2E and verify RED**

```bash
npx playwright test tests/e2e/dashboard.spec.ts --grep "assisted repeated runs"
```

Expected: fail because no `Accept baseline` button exists.

- [x] **Step 3: Add client action component**

Create `src/components/visual-diff-actions.tsx`:

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function VisualDiffActions({ artifactId }: { artifactId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"accepted" | "ignored" | "needs-follow-up" | null>(null);

  async function submit(decision: "accepted" | "ignored" | "needs-follow-up") {
    setBusy(decision);
    await fetch(`/api/visual-diffs/${artifactId}/decision`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        decision,
        operator: "local-operator",
        notes: decision === "accepted" ? "Accepted as reviewed visual baseline." : "",
      }),
    });
    setBusy(null);
    router.refresh();
  }

  return (
    <div className="task-actions" aria-label="Visual diff actions">
      <button className="button secondary" type="button" disabled={busy !== null} onClick={() => submit("accepted")}>
        {busy === "accepted" ? "Saving..." : "Accept baseline"}
      </button>
      <button className="button secondary" type="button" disabled={busy !== null} onClick={() => submit("needs-follow-up")}>
        Needs follow-up
      </button>
      <button className="button secondary" type="button" disabled={busy !== null} onClick={() => submit("ignored")}>
        Ignore
      </button>
    </div>
  );
}
```

- [x] **Step 4: Render actions in run and broker pages**

Import and render under each screenshot diff card:

```tsx
import { VisualDiffActions } from "@/components/visual-diff-actions";

<VisualDiffActions artifactId={diff.artifact.id} />
```

- [x] **Step 5: Run E2E and verify GREEN**

```bash
npx playwright test tests/e2e/dashboard.spec.ts --grep "assisted repeated runs"
```

Expected: E2E passes and the button is visible.

- [x] **Step 6: Commit**

```bash
git add src/components/visual-diff-actions.tsx src/app/runs/[id]/page.tsx src/app/brokers/[id]/page.tsx messages/en.json messages/zh.json tests/e2e/dashboard.spec.ts
git commit -m "feat: add visual diff baseline review UI"
```

---

## Phase 2: Runner Execution Hardening

### Task 4: Add Due Queue Worker Loop

**Files:**
- Create: `src/lib/runner-worker.ts`
- Create: `src/lib/runner-worker.test.ts`
- Create: `src/app/api/runner-worker/run-once/route.ts`
- Modify: `src/lib/store.ts`

- [x] **Step 1: Write failing worker test**

Create `src/lib/runner-worker.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { createRunWorkerSummary } from "@/lib/runner-worker";
import type { RunQueueItem } from "@/lib/types";

describe("runner worker", () => {
  it("summarizes processed queue item outcomes", () => {
    const items = [
      { id: "q1", status: "completed" },
      { id: "q2", status: "paused" },
      { id: "q3", status: "failed" },
    ] as RunQueueItem[];

    expect(createRunWorkerSummary(items)).toEqual({
      processed: 3,
      completed: 1,
      paused: 1,
      failed: 1,
    });
  });
});
```

- [x] **Step 2: Run test and verify RED**

```bash
npm run test -- src/lib/runner-worker.test.ts
```

Expected: fail because module does not exist.

- [x] **Step 3: Implement worker summary and process function**

Create `src/lib/runner-worker.ts`:

```ts
import type { RunQueueItem } from "@/lib/types";

export type RunWorkerSummary = {
  processed: number;
  completed: number;
  paused: number;
  failed: number;
};

export function createRunWorkerSummary(items: RunQueueItem[]): RunWorkerSummary {
  return {
    processed: items.length,
    completed: items.filter((item) => item.status === "completed").length,
    paused: items.filter((item) => item.status === "paused").length,
    failed: items.filter((item) => item.status === "failed").length,
  };
}
```

- [x] **Step 4: Add store helper**

Add to `src/lib/store.ts`:

```ts
export async function runDueQueueItems(limit = 3): Promise<RunWorkerSummary> {
  const sql = getDb();
  const rows = await sql`
    select * from run_queue_items
    where status = 'queued'
      and (next_run_at is null or next_run_at <= now())
    order by priority desc, created_at asc
    limit ${limit}
  `;

  const processed: RunQueueItem[] = [];
  for (const row of rows) {
    processed.push(await startRunQueueItem(dbRowToRunQueueItem(row).id));
  }

  return createRunWorkerSummary(processed);
}
```

- [x] **Step 5: Add route**

Create `src/app/api/runner-worker/run-once/route.ts`:

```ts
import { runDueQueueItems } from "@/lib/store";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const limit = typeof body.limit === "number" ? body.limit : 3;
  const summary = await runDueQueueItems(limit);
  return NextResponse.json({ summary });
}
```

- [x] **Step 6: Run tests**

```bash
npm run test -- src/lib/runner-worker.test.ts
npm run test
```

Expected: all tests pass.

- [x] **Step 7: Commit**

```bash
git add src/lib/runner-worker.ts src/lib/runner-worker.test.ts src/lib/store.ts src/app/api/runner-worker
git commit -m "feat: add due queue worker loop"
```

---

## Phase 3: Real-Site Depth for First Brokers

### Task 5: Deepen Plus500, Fusion Markets, FP Markets Script Profiles

**Files:**
- Modify: `src/lib/broker-script-profiles.ts`
- Modify: `src/lib/broker-script-profiles.test.ts`
- Modify: `src/lib/live-probe-runner.ts`
- Test: `src/lib/live-probe-runner.test.ts`

- [x] **Step 1: Add profile tests for three priority brokers**

Append to `src/lib/broker-script-profiles.test.ts`:

```ts
it.each(["plus500", "fusion-markets", "fp-markets"])("%s has a broker-specific onboarding profile", (brokerId) => {
  const profile = getBrokerScriptProfile(brokerId);
  expect(profile.id).toContain(brokerId);
  expect(profile.signupCandidates.length).toBeGreaterThanOrEqual(2);
  expect(profile.defensiveCheckpoints).toContain("email");
  expect(profile.assistedStages).toEqual(expect.arrayContaining(["kyc", "poa", "deposit-gate"]));
});
```

- [x] **Step 2: Run test and verify RED if profile depth is missing**

```bash
npm run test -- src/lib/broker-script-profiles.test.ts
```

Expected: fail for any broker with insufficient profile depth.

- [x] **Step 3: Update profiles**

Ensure each priority profile has:

```ts
{
  id: "plus500-cfd-onboarding-v1",
  brokerId: "plus500",
  signupCandidates: [
    { textMatches: ["start trading", "create account", "open account"], hrefIncludes: ["plus500", "register", "signup"] },
    { textMatches: ["login", "sign up"], hrefIncludes: ["plus500.com"] },
  ],
  defensiveCheckpoints: ["cloudflare", "captcha", "slider", "email", "mfa", "liveness", "kyc", "poa"],
  assistedStages: ["profile", "suitability", "kyc", "poa", "deposit-gate"],
}
```

Use equivalent broker-specific URLs/text for Fusion Markets and FP Markets.

- [x] **Step 4: Add live probe selector fallback test**

Add to `src/lib/live-probe-runner.test.ts`:

```ts
it("prefers broker-specific signup candidates before generic links", () => {
  const candidate = selectSignupCandidate([
    { text: "Open Account", href: "https://app.plus500.com/register" },
    { text: "Contact", href: "https://plus500.com/contact" },
  ], getBrokerScriptProfile("plus500"));

  expect(candidate?.href).toContain("register");
});
```

- [x] **Step 5: Run targeted tests**

```bash
npm run test -- src/lib/broker-script-profiles.test.ts src/lib/live-probe-runner.test.ts
```

Expected: pass.

- [x] **Step 6: Commit**

```bash
git add src/lib/broker-script-profiles.ts src/lib/broker-script-profiles.test.ts src/lib/live-probe-runner.ts src/lib/live-probe-runner.test.ts
git commit -m "feat: deepen priority broker live probe profiles"
```

---

## Phase 4: Authorized Test Inbox Integration

### Task 6: Add Test Inbox Parser

**Files:**
- Create: `src/lib/test-inbox.ts`
- Create: `src/lib/test-inbox.test.ts`
- Modify: `src/lib/types.ts`

- [x] **Step 1: Write failing parser tests**

Create `src/lib/test-inbox.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { extractVerificationEvidence } from "@/lib/test-inbox";

describe("test inbox parser", () => {
  it("extracts verification link and code from authorized test email", () => {
    const evidence = extractVerificationEvidence({
      subject: "Verify your Plus500 account",
      text: "Your verification code is 123456. Click https://example.test/verify?token=abc to continue.",
      html: "",
    });

    expect(evidence).toEqual({
      code: "123456",
      links: ["https://example.test/verify?token=abc"],
    });
  });

  it("returns empty evidence when no verification content exists", () => {
    expect(extractVerificationEvidence({ subject: "Welcome", text: "No code here.", html: "" })).toEqual({
      links: [],
    });
  });
});
```

- [x] **Step 2: Run test and verify RED**

```bash
npm run test -- src/lib/test-inbox.test.ts
```

Expected: fail because module does not exist.

- [x] **Step 3: Implement parser only**

Create `src/lib/test-inbox.ts`:

```ts
export type TestInboxMessage = {
  subject: string;
  text: string;
  html: string;
};

export type VerificationEvidence = {
  code?: string;
  links: string[];
};

export function extractVerificationEvidence(message: TestInboxMessage): VerificationEvidence {
  const content = `${message.subject}\n${message.text}\n${message.html}`;
  const code = content.match(/\b\d{6}\b/)?.[0];
  const links = Array.from(content.matchAll(/https?:\/\/[^\s"'<>]+/g)).map((match) => match[0]);
  return code ? { code, links } : { links };
}
```

- [x] **Step 4: Run test and full suite**

```bash
npm run test -- src/lib/test-inbox.test.ts
npm run test
```

Expected: all tests pass.

- [x] **Step 5: Commit**

```bash
git add src/lib/test-inbox.ts src/lib/test-inbox.test.ts
git commit -m "feat: parse authorized test inbox verification evidence"
```

---

## Phase 5: Reporting and Review Closure

### Task 7: Add Baseline Review Metrics to Operational Report

**Files:**
- Modify: `src/lib/reporting.ts`
- Modify: `src/lib/reporting.test.ts`
- Modify: `src/lib/store.ts`
- Modify: `src/app/page.tsx`
- Modify: `messages/en.json`
- Modify: `messages/zh.json`

- [x] **Step 1: Add failing report test**

Append to `src/lib/reporting.test.ts`:

```ts
it("summarizes visual diff review decisions", () => {
  const report = createAutomationReport({
    generatedAt,
    summary: {
      targetCount: 1,
      sourceStatus: "live",
      sourceCapturedAt: generatedAt,
      targets: 1,
      enabledTargets: 1,
      runs: 2,
      pausedRuns: 0,
      openHumanTasks: 0,
      changes: 1,
    },
    matrix: [],
    profileQuality: { total: 1, profileHit: 1, genericFallback: 0, manualReview: 0, defensivePause: 0, notRun: 0, maintenanceNeeded: 0 },
    businessDiffs: [],
    changes: [],
    visualDiffArtifacts: [],
    visualDiffDecisions: [
      { id: "d1", artifactId: "a1", brokerId: "plus500", brokerName: "Plus500", stage: "kyc", decision: "accepted", operator: "local", notes: "", createdAt: generatedAt, auditTrail: [] },
      { id: "d2", artifactId: "a2", brokerId: "plus500", brokerName: "Plus500", stage: "poa", decision: "needs-follow-up", operator: "local", notes: "", createdAt: generatedAt, auditTrail: [] },
    ],
    humanTasks: [],
  });

  expect(report.visualReview).toEqual({
    accepted: 1,
    ignored: 0,
    needsFollowUp: 1,
    new: 0,
  });
});
```

- [x] **Step 2: Run test and verify RED**

```bash
npm run test -- src/lib/reporting.test.ts
```

Expected: fail because `visualReview` is not part of the report.

- [x] **Step 3: Add report field**

Extend `AutomationReport` in `src/lib/reporting.ts`:

```ts
visualReview: {
  accepted: number;
  ignored: number;
  needsFollowUp: number;
  new: number;
};
```

Count decisions from `visualDiffDecisions`.

- [x] **Step 4: Query decisions from store**

In `getAutomationReport()` load:

```ts
sql`select * from visual_diff_decisions order by created_at desc`
```

Map rows into `VisualDiffDecision[]` and pass them to `createAutomationReport`.

- [x] **Step 5: Display metrics on Dashboard**

Add four report counters:

```tsx
<Metric icon={<Check size={15} />} label={t("report.acceptedBaselines")} value={report.visualReview.accepted} />
<Metric icon={<AlertTriangle size={15} />} label={t("report.followUpBaselines")} value={report.visualReview.needsFollowUp} />
```

- [x] **Step 6: Run verification**

```bash
npm run test
npm run lint
npm run build
npx playwright test
```

Expected: all pass.

- [x] **Step 7: Commit**

```bash
git add src/lib/reporting.ts src/lib/reporting.test.ts src/lib/store.ts src/app/page.tsx messages/en.json messages/zh.json
git commit -m "feat: report visual baseline review status"
```

---

## Phase 6: Operational Readiness

### Task 8: Add Local Docker Compose Runtime Contract

**Files:**
- Create or modify: `docker-compose.yml`
- Create: `.env.example`
- Modify: `README.md`

- [x] **Step 1: Add Docker services**

`docker-compose.yml` must include:

```yaml
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_USER: otacation
      POSTGRES_PASSWORD: otacation
      POSTGRES_DB: otacation
    ports:
      - "5432:5432"
    volumes:
      - otacation-postgres:/var/lib/postgresql/data

  minio:
    image: minio/minio:RELEASE.2025-04-22T22-12-26Z
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: otacation
      MINIO_ROOT_PASSWORD: otacation-local-only
    ports:
      - "9000:9000"
      - "9001:9001"
    volumes:
      - otacation-minio:/data

volumes:
  otacation-postgres:
  otacation-minio:
```

- [x] **Step 2: Add env example**

`.env.example`:

```bash
DATABASE_URL=postgres://otacation:otacation@127.0.0.1:5432/otacation
ARTIFACT_ROOT=artifacts
NEXT_PUBLIC_APP_ENV=local
```

- [x] **Step 3: Update README local workflow**

Add:

```md
## Local Runtime

```bash
cp .env.example .env.local
docker compose up -d postgres minio
npm install
npm run dev
```

Run verification:

```bash
npm run test
npm run lint
npm run build
npx playwright test
```
```

- [x] **Step 4: Run verification**

```bash
docker compose config
npm run test
npm run lint
npm run build
```

Expected: Docker config is valid and tests/build pass.

- [x] **Step 5: Commit**

```bash
git add docker-compose.yml .env.example README.md
git commit -m "chore: document local runtime contract"
```

---

## Final Verification Checklist

- [x] `npm run test`
- [x] `npm run lint`
- [x] `npm run build`
- [x] `npx playwright test`
- [x] `curl -s http://127.0.0.1:3100/api/reports/summary`
- [x] Manual browser check at `http://127.0.0.1:3100`
- [x] Confirm a repeated assisted run creates screenshot diffs.
- [x] Confirm KYC/POA visual diffs can be accepted as baseline.
- [x] Confirm report shows baseline review counts.
- [x] Confirm no CAPTCHA/Cloudflare/slider/email/MFA/KYC/POA bypass logic was added.

## Commit Sequence

1. `feat: add visual diff baseline review model`
2. `feat: persist visual diff review decisions`
3. `feat: add visual diff baseline review UI`
4. `feat: add due queue worker loop`
5. `feat: deepen priority broker live probe profiles`
6. `feat: parse authorized test inbox verification evidence`
7. `feat: report visual baseline review status`
8. `chore: document local runtime contract`

## Execution Recommendation

Start with Phase 1 and Phase 5 before expanding real-site scripts. Baseline review closes the historical comparison loop and gives analysts a way to decide whether a visual change is a real business change or a new accepted baseline. After that, deepen Plus500, Fusion Markets, and FP Markets as the first real-site proving set.
