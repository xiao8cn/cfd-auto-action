import type {
  AutomationSettings,
  AutomationSettingsPatch,
  RunMode,
  SensitiveArtifactPolicy,
} from "@/lib/types";

const runModes = new Set<RunMode>(["mock", "live-probe", "assisted"]);
const sensitiveArtifactPolicies = new Set<SensitiveArtifactPolicy>(["skip-raw", "redacted-only", "allow-raw-test-only"]);

export const DEFAULT_AUTOMATION_SETTINGS: AutomationSettings = {
  id: "default",
  sourceUrl: "https://www.bestbrokers.com/cfd-brokers/",
  defaultRunMode: "mock",
  scheduleEnabled: false,
  scheduleCron: "0 8 * * 1",
  artifactRetentionDays: 30,
  sensitiveArtifactPolicy: "allow-raw-test-only",
  testPersonaRef: "local-test-persona",
  credentialVaultRef: "local-env-or-1password-reference",
  updatedAt: "2026-05-16T00:00:00.000Z",
  updatedBy: "system",
  auditTrail: ["Default local test settings created. Raw KYC/POA screenshots are allowed for controlled test identities."],
};

export function applyAutomationSettingsPatch(
  current: AutomationSettings,
  patch: AutomationSettingsPatch,
  now = new Date().toISOString(),
): AutomationSettings {
  const next: AutomationSettings = {
    ...current,
    ...patch,
    updatedAt: now,
    updatedBy: sanitizeText(patch.updatedBy) || current.updatedBy || "local-operator",
  };

  if (!runModes.has(next.defaultRunMode)) {
    throw new Error(`Unsupported default run mode: ${next.defaultRunMode}`);
  }
  if (!sensitiveArtifactPolicies.has(next.sensitiveArtifactPolicy)) {
    throw new Error(`Unsupported sensitive artifact policy: ${next.sensitiveArtifactPolicy}`);
  }

  next.sourceUrl = sanitizeText(next.sourceUrl) || DEFAULT_AUTOMATION_SETTINGS.sourceUrl;
  next.scheduleCron = sanitizeText(next.scheduleCron);
  next.testPersonaRef = sanitizeText(next.testPersonaRef);
  next.credentialVaultRef = sanitizeText(next.credentialVaultRef);
  next.artifactRetentionDays = clampInteger(next.artifactRetentionDays, 1, 365);
  next.auditTrail = [
    ...current.auditTrail,
    `Updated by ${next.updatedBy}; retention=${next.artifactRetentionDays}d; sensitivePolicy=${next.sensitiveArtifactPolicy}.`,
  ];

  return next;
}

function sanitizeText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function clampInteger(value: unknown, min: number, max: number) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return min;
  }
  return Math.min(max, Math.max(min, Math.trunc(numeric)));
}
