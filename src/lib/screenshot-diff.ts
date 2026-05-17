import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { readArtifactBytes, storeArtifactFile, storageConfigFromEnv, type ArtifactStorageConfig } from "@/lib/artifact-storage";
import type { Artifact, AutomationRun, ChangeRecord, FlowStep } from "@/lib/types";

export type ScreenshotDiffPlan = {
  artifacts: Artifact[];
  changes: ChangeRecord[];
};

export type ScreenshotStageBaseline = {
  run: AutomationRun;
  step: FlowStep;
  artifact: Artifact;
};

export function selectScreenshotBaselineRun({
  currentRunId,
  candidateRuns,
}: {
  currentRunId: string;
  candidateRuns: AutomationRun[];
}) {
  return candidateRuns
    .filter((run) => run.id !== currentRunId)
    .filter((run) => run.status === "completed")
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
}

export async function createScreenshotDiffPlan(input: {
  baselineRun?: AutomationRun;
  currentRun: AutomationRun;
  baselineSteps?: FlowStep[];
  currentSteps: FlowStep[];
  baselineArtifacts?: Artifact[];
  baselineOverridesByStage?: Record<string, ScreenshotStageBaseline>;
  currentArtifacts: Artifact[];
  artifactRoot: string;
  createdAt?: string;
}): Promise<ScreenshotDiffPlan> {
  if (!input.baselineRun && !input.baselineOverridesByStage) {
    return { artifacts: [], changes: [] };
  }

  const createdAt = input.createdAt ?? new Date().toISOString();
  const baselineStepsById = new Map((input.baselineSteps ?? []).map((step) => [step.id, step]));
  const currentStepsById = new Map(input.currentSteps.map((step) => [step.id, step]));
  const baselineByStage = new Map<string, ScreenshotStageBaseline>();
  const artifacts: Artifact[] = [];
  const changes: ChangeRecord[] = [];

  if (input.baselineRun) {
    for (const artifact of input.baselineArtifacts ?? []) {
      const step = baselineStepsById.get(artifact.stepId);
      if (!step || !isComparableScreenshot(artifact)) {
        continue;
      }
      baselineByStage.set(step.stage, { artifact, step, run: input.baselineRun });
    }
  }

  for (const [stage, baseline] of Object.entries(input.baselineOverridesByStage ?? {})) {
    if (isComparableScreenshot(baseline.artifact)) {
      baselineByStage.set(stage, baseline);
    }
  }

  for (const currentArtifact of input.currentArtifacts) {
    const currentStep = currentStepsById.get(currentArtifact.stepId);
    if (!currentStep || !isComparableScreenshot(currentArtifact)) {
      continue;
    }

    const baseline = baselineByStage.get(currentStep.stage);
    if (!baseline) {
      continue;
    }

    const storageConfig = storageConfigForArtifacts(input.artifactRoot, baseline.artifact, currentArtifact);
    const comparison = await compareArtifacts(baseline.artifact, currentArtifact, storageConfig);
    if (!comparison) {
      continue;
    }
    if (!comparison.changed) {
      continue;
    }

    const diffArtifact = await createDiffArtifact({
      artifactRoot: input.artifactRoot,
      baselineRun: baseline.run,
      currentRun: input.currentRun,
      baselineStep: baseline.step,
      currentStep,
      baselineArtifact: baseline.artifact,
      currentArtifact,
      comparison,
      createdAt,
      storageConfig,
    });
    artifacts.push(diffArtifact);
    changes.push({
      id: `change-${input.currentRun.id}-${currentStep.stage}-screenshot-diff`,
      brokerId: input.currentRun.brokerId,
      brokerName: input.currentRun.brokerName,
      baselineRunId: baseline.run.id,
      currentRunId: input.currentRun.id,
      changedArea: `Screenshot diff: ${currentStep.stage}`,
      severity: currentStep.sensitive ? "medium" : "low",
      analystDecision: "new",
      summary: `${currentStep.stage} screenshot changed compared with baseline run ${baseline.run.id}. Baseline hash ${comparison.baselineHash.slice(0, 12)}, current hash ${comparison.currentHash.slice(0, 12)}.`,
      notes: `Visual diff artifact: ${diffArtifact.id}`,
      createdAt,
    });
  }

  return { artifacts, changes };
}

function isComparableScreenshot(artifact: Artifact) {
  return artifact.kind === "screenshot" && artifact.privacy !== "skipped-sensitive" && Boolean(artifact.uri);
}

async function compareArtifacts(baseline: Artifact, current: Artifact, storageConfig: ArtifactStorageConfig) {
  const [baselineBytes, currentBytes] = await Promise.all([
    readArtifactBytes(baseline, storageConfig),
    readArtifactBytes(current, storageConfig),
  ]).catch(() => []);
  if (!baselineBytes || !currentBytes) {
    return undefined;
  }
  const baselineHash = sha256(baselineBytes);
  const currentHash = sha256(currentBytes);
  return {
    changed: baselineHash !== currentHash,
    baselineHash,
    currentHash,
    baselineBytes: baselineBytes.byteLength,
    currentBytes: currentBytes.byteLength,
  };
}

async function createDiffArtifact(input: {
  artifactRoot: string;
  baselineRun: AutomationRun;
  currentRun: AutomationRun;
  baselineStep: FlowStep;
  currentStep: FlowStep;
  baselineArtifact: Artifact;
  currentArtifact: Artifact;
  comparison: Awaited<ReturnType<typeof compareArtifacts>>;
  createdAt: string;
  storageConfig: ArtifactStorageConfig;
}): Promise<Artifact> {
  const dir = path.join(input.artifactRoot, input.currentRun.id, "screenshot-diffs");
  await fs.mkdir(dir, { recursive: true });
  const uri = path.join(dir, `${input.currentStep.stage}.html`);
  const privacy = input.currentStep.sensitive || input.currentArtifact.privacy === "sensitive-raw" || input.baselineArtifact.privacy === "sensitive-raw"
    ? "sensitive-raw"
    : "non-sensitive";

  await fs.writeFile(uri, renderDiffHtml(input), "utf8");
  const storedUri = await storeArtifactFile(uri, {
    runId: input.currentRun.id,
    fileName: `screenshot-diffs/${input.currentStep.stage}.html`,
  }, input.storageConfig);

  return {
    id: `artifact-${input.currentStep.id}-visual-diff`,
    runId: input.currentRun.id,
    stepId: input.currentStep.id,
    kind: "visual-diff",
    privacy,
    uri: storedUri,
    createdAt: input.createdAt,
    retentionDays: 90,
  };
}

function renderDiffHtml(input: {
  baselineRun: AutomationRun;
  currentRun: AutomationRun;
  baselineStep: FlowStep;
  currentStep: FlowStep;
  baselineArtifact: Artifact;
  currentArtifact: Artifact;
  comparison: Awaited<ReturnType<typeof compareArtifacts>>;
}) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Screenshot Diff - ${escapeHtml(input.currentRun.brokerName)} - ${escapeHtml(input.currentStep.stage)}</title>
    <style>
      body { margin: 0; font: 14px system-ui, sans-serif; background: #0b0f14; color: #e7edf5; }
      main { padding: 24px; }
      h1 { margin: 0 0 12px; font-size: 22px; }
      .meta { display: grid; gap: 6px; margin-bottom: 18px; color: #8f9daf; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
      .panel { border: 1px solid #273241; border-radius: 8px; overflow: hidden; background: #121821; }
      .panel h2 { margin: 0; padding: 10px 12px; font-size: 13px; border-bottom: 1px solid #273241; }
      img { display: block; width: 100%; height: auto; background: #080c11; }
      code { color: #64a8ff; }
    </style>
  </head>
  <body>
    <main>
      <h1>Screenshot Diff</h1>
      <div class="meta">
        <span>Broker: <strong>${escapeHtml(input.currentRun.brokerName)}</strong></span>
        <span>Stage: <code>${escapeHtml(input.currentStep.stage)}</code></span>
        <span>Baseline run: <code>${escapeHtml(input.baselineRun.id)}</code> hash <code>${input.comparison!.baselineHash}</code> bytes ${input.comparison!.baselineBytes}</span>
        <span>Current run: <code>${escapeHtml(input.currentRun.id)}</code> hash <code>${input.comparison!.currentHash}</code> bytes ${input.comparison!.currentBytes}</span>
      </div>
      <div class="grid">
        <section class="panel">
          <h2>Baseline</h2>
          <img src="${escapeAttribute(`/api/artifacts/${input.baselineArtifact.id}`)}" alt="Baseline screenshot" />
        </section>
        <section class="panel">
          <h2>Current</h2>
          <img src="${escapeAttribute(`/api/artifacts/${input.currentArtifact.id}`)}" alt="Current screenshot" />
        </section>
      </div>
    </main>
  </body>
</html>`;
}

function sha256(bytes: Buffer) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function storageConfigForArtifacts(artifactRoot: string, ...artifacts: Artifact[]): ArtifactStorageConfig {
  if (artifacts.some((artifact) => artifact.uri?.startsWith("s3://"))) {
    return storageConfigFromEnv();
  }
  return { driver: "file", root: path.resolve(artifactRoot) };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttribute(value: string) {
  return escapeHtml(value);
}
