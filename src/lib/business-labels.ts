import type { BusinessSnapshotJson } from "@/lib/types";

type SnapshotArrayKey =
  | "requiredFields"
  | "optionalFields"
  | "documentsRequested"
  | "countryRestrictions"
  | "accountTypeOptions"
  | "suitabilityQuestions";

const labelMapping: Record<string, SnapshotArrayKey> = {
  "required-field": "requiredFields",
  "optional-field": "optionalFields",
  "document-requested": "documentsRequested",
  "country-restriction": "countryRestrictions",
  "account-type": "accountTypeOptions",
  "suitability-question": "suitabilityQuestions",
};

export function businessSnapshotFromLabels(
  labels: string[],
  fallback: BusinessSnapshotJson = {},
): BusinessSnapshotJson {
  const dynamic: BusinessSnapshotJson = {};

  for (const label of labels) {
    const parsed = parseBusinessLabel(label);
    if (!parsed) {
      continue;
    }

    if (parsed.prefix === "deposit-gate") {
      if (isDepositGateState(parsed.value)) {
        dynamic.depositGateState = parsed.value;
      }
      continue;
    }

    const key = labelMapping[parsed.prefix];
    if (!key) {
      continue;
    }

    const values = new Set([...(dynamic[key] ?? []), parsed.value]);
    dynamic[key] = [...values].sort();
  }

  return {
    ...fallback,
    ...dynamic,
  };
}

function parseBusinessLabel(label: string) {
  const separatorIndex = label.indexOf(":");
  if (separatorIndex === -1) {
    return undefined;
  }

  const prefix = label.slice(0, separatorIndex).trim();
  const value = label.slice(separatorIndex + 1).trim();
  if (!prefix || !value) {
    return undefined;
  }
  return { prefix, value };
}

function isDepositGateState(value: string): value is NonNullable<BusinessSnapshotJson["depositGateState"]> {
  return value === "not-reached"
    || value === "before-kyc"
    || value === "after-kyc"
    || value === "after-poa"
    || value === "unknown";
}
