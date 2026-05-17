import type { BusinessSnapshotJson, BusinessSnapshotSensitivity, FlowStage } from "@/lib/types";
import { classifyBrokerDeepFlowObservation } from "@/lib/broker-deep-flow";
import { getBrokerScriptProfile } from "@/lib/broker-script-profiles";
import { businessLabelsFromPageText, businessSnapshotFromLabels } from "@/lib/business-labels";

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
  pageText?: string;
  fieldHints?: string[];
  detectedLabels?: string[];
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
  detectedLabels: string[];
  operator: string;
  createdAt: string;
  auditTrail: string[];
};

const sensitiveStages = new Set<FlowStage>(["kyc", "poa"]);
const observedDeepStages = new Set<FlowStage>(["profile", "suitability", "kyc", "poa", "deposit-gate"]);

export function createAssistedObservation(input: AssistedObservationInput): AssistedObservation {
  const createdAt = input.createdAt ?? new Date().toISOString();
  const deepObservation = classifyBrokerDeepFlowObservation(getBrokerScriptProfile(input.brokerId), {
    url: input.url,
    bodyText: input.pageText ?? "",
    fieldHints: input.fieldHints,
  });
  const stage = input.stage === "signup" && deepObservation.stage ? deepObservation.stage : input.stage;
  const sensitive = sensitiveStages.has(stage) || deepObservation.sensitive;
  const inferredLabels = deepObservation.labels.length > 0
    ? deepObservation.labels
    : businessLabelsFromPageText({
      bodyText: input.pageText ?? "",
      fieldHints: input.fieldHints,
    });
  const baseDetectedLabels = labelsForSelectedStage(
    input,
    stage,
    mergeLabels(input.detectedLabels, inferredLabels),
  );
  const detectedLabels = baseDetectedLabels.length > 0
    ? baseDetectedLabels
    : businessLabelsFromPageText({
      bodyText: input.pageText ?? "",
      fieldHints: input.fieldHints,
    });
  const inferredSnapshot = businessSnapshotFromLabels(detectedLabels);
  const manualSnapshot: BusinessSnapshotJson = {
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
  const snapshotJson = mergeSnapshots(inferredSnapshot, manualSnapshot);

  removeEmpty(snapshotJson);

  return {
    id: `assisted-observation-${input.humanTaskId}-${input.stage}-${createdAt}`,
    humanTaskId: input.humanTaskId,
    runId: input.runId,
    brokerId: input.brokerId,
    brokerName: input.brokerName,
    stage,
    url: input.url,
    snapshotJson,
    sensitivity: sensitive ? "redacted" : "non-sensitive",
    detectedLabels,
    operator: input.operator || "local-operator",
    createdAt,
    auditTrail: [`${createdAt}: ${input.operator || "local-operator"} captured ${stage} assisted observation.`],
  };
}

function labelsForSelectedStage(
  input: AssistedObservationInput,
  stage: FlowStage,
  labels: string[],
) {
  const explicitDeepStage = input.stage !== "signup" && observedDeepStages.has(stage);
  if (!explicitDeepStage) {
    return labels;
  }

  return [
    `deep-flow-stage:${stage}`,
    `broker-stage:${input.brokerId}:${stage}`,
    ...labels.filter((label) =>
      !label.startsWith("deep-flow-stage:") &&
      !label.startsWith("broker-stage:")
    ),
  ];
}

function mergeLabels(...lists: Array<string[] | undefined>) {
  return [...new Set(lists.flatMap((list) => list ?? []).map((label) => label.trim()).filter(Boolean))];
}

function normalizeList(values?: string[]) {
  const normalized = [...new Set((values ?? []).map((value) => value.trim().toLowerCase()).filter(Boolean))];
  return normalized.length > 0 ? normalized : undefined;
}

function cleanText(value?: string) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function mergeSnapshots(inferred: BusinessSnapshotJson, manual: BusinessSnapshotJson): BusinessSnapshotJson {
  return {
    requiredFields: mergeLists(inferred.requiredFields, manual.requiredFields),
    optionalFields: mergeLists(inferred.optionalFields, manual.optionalFields),
    documentsRequested: mergeLists(inferred.documentsRequested, manual.documentsRequested),
    countryRestrictions: mergeLists(inferred.countryRestrictions, manual.countryRestrictions),
    accountTypeOptions: mergeLists(inferred.accountTypeOptions, manual.accountTypeOptions),
    suitabilityQuestions: mergeLists(inferred.suitabilityQuestions, manual.suitabilityQuestions),
    depositGateState: manual.depositGateState ?? inferred.depositGateState,
    manualBlockerReason: manual.manualBlockerReason ?? inferred.manualBlockerReason,
    operatorNotes: manual.operatorNotes ?? inferred.operatorNotes,
  };
}

function mergeLists(...lists: Array<string[] | undefined>) {
  const values = [...new Set(lists.flatMap((list) => list ?? []).map((value) => value.trim().toLowerCase()).filter(Boolean))];
  return values.length > 0 ? values : undefined;
}

function removeEmpty(snapshot: BusinessSnapshotJson) {
  for (const key of Object.keys(snapshot) as Array<keyof BusinessSnapshotJson>) {
    if (snapshot[key] === undefined) {
      delete snapshot[key];
    }
  }
}
