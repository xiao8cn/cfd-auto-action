import type { BusinessSnapshotJson, BusinessSnapshotSensitivity, FlowStage } from "@/lib/types";

export type AssistedObservationInput = {
  humanTaskId: string;
  runId: string;
  brokerId: string;
  brokerName: string;
  stage: FlowStage;
  url: string;
  requiredFields?: string[];
  optionalFields?: string[];
  documentsRequested?: string[];
  countryRestrictions?: string[];
  accountTypeOptions?: string[];
  suitabilityQuestions?: string[];
  depositGateState?: BusinessSnapshotJson["depositGateState"];
  manualBlockerReason?: string;
  operatorNotes?: string;
  operator?: string;
  createdAt?: string;
};

export type AssistedObservation = {
  id: string;
  humanTaskId: string;
  runId: string;
  brokerId: string;
  brokerName: string;
  stage: FlowStage;
  url: string;
  snapshotJson: BusinessSnapshotJson;
  sensitivity: BusinessSnapshotSensitivity;
  operator: string;
  createdAt: string;
  auditTrail: string[];
};

const sensitiveStages = new Set<FlowStage>(["kyc", "poa"]);

export function createAssistedObservation(input: AssistedObservationInput): AssistedObservation {
  const createdAt = input.createdAt ?? new Date().toISOString();
  const sensitive = sensitiveStages.has(input.stage);
  const snapshotJson: BusinessSnapshotJson = {
    requiredFields: normalizeList(input.requiredFields),
    optionalFields: normalizeList(input.optionalFields),
    documentsRequested: normalizeList(input.documentsRequested),
    countryRestrictions: normalizeList(input.countryRestrictions),
    accountTypeOptions: normalizeList(input.accountTypeOptions),
    suitabilityQuestions: normalizeList(input.suitabilityQuestions),
    depositGateState: input.depositGateState,
    manualBlockerReason: cleanText(input.manualBlockerReason),
    operatorNotes: sensitive && input.operatorNotes ? "Sensitive operator notes redacted." : cleanText(input.operatorNotes),
  };

  removeEmpty(snapshotJson);

  return {
    id: `assisted-observation-${input.humanTaskId}-${input.stage}-${createdAt}`,
    humanTaskId: input.humanTaskId,
    runId: input.runId,
    brokerId: input.brokerId,
    brokerName: input.brokerName,
    stage: input.stage,
    url: input.url,
    snapshotJson,
    sensitivity: sensitive ? "redacted" : "non-sensitive",
    operator: input.operator || "local-operator",
    createdAt,
    auditTrail: [`${createdAt}: ${input.operator || "local-operator"} captured ${input.stage} assisted observation.`],
  };
}

function normalizeList(values?: string[]) {
  const normalized = [...new Set((values ?? []).map((value) => value.trim().toLowerCase()).filter(Boolean))];
  return normalized.length > 0 ? normalized : undefined;
}

function cleanText(value?: string) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function removeEmpty(snapshot: BusinessSnapshotJson) {
  for (const key of Object.keys(snapshot) as Array<keyof BusinessSnapshotJson>) {
    if (snapshot[key] === undefined) {
      delete snapshot[key];
    }
  }
}
