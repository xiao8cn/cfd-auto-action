import crypto from "node:crypto";
import type { BusinessSnapshotJson, FlowStep, StepBusinessSnapshot } from "@/lib/types";

export function createSnapshotForStep(
  step: FlowStep,
  snapshotJson: BusinessSnapshotJson,
): StepBusinessSnapshot {
  const sanitized = sanitizeSnapshot(step, snapshotJson);
  return {
    id: `snapshot-${step.id}`,
    runId: step.runId,
    stepId: step.id,
    stage: step.stage,
    snapshotJson: sanitized,
    sensitivity: step.sensitive ? "sensitive-skipped" : "non-sensitive",
    comparableHash: hashComparable(sanitized),
    createdAt: new Date().toISOString(),
  };
}

export function hashComparable(snapshotJson: BusinessSnapshotJson) {
  return crypto.createHash("sha256").update(stableStringify(snapshotJson)).digest("hex");
}

function sanitizeSnapshot(step: FlowStep, snapshotJson: BusinessSnapshotJson): BusinessSnapshotJson {
  if (!step.sensitive) {
    return normalizeSnapshot(snapshotJson);
  }

  return normalizeSnapshot({
    ...snapshotJson,
    operatorNotes: snapshotJson.operatorNotes ? "Sensitive operator notes redacted." : undefined,
  });
}

function normalizeSnapshot(snapshotJson: BusinessSnapshotJson): BusinessSnapshotJson {
  return Object.fromEntries(
    Object.entries(snapshotJson)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [
        key,
        Array.isArray(value) ? [...value].map(String).filter(Boolean).sort() : value,
      ]),
  ) as BusinessSnapshotJson;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}
