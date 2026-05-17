import { getBrokerScriptProfile, type BrokerScriptProfile, type DeepFlowStageHint } from "@/lib/broker-script-profiles";
import type { FlowStage, HumanTaskReason } from "@/lib/types";

export type AssistedObservationStageTemplate = {
  stage: FlowStage;
  title: string;
  requiredFieldHints: string[];
  documentHints: string[];
  blockerHints: string[];
  operatorGuidance: string[];
};

export type AssistedObservationTemplate = {
  brokerId: string;
  brokerName: string;
  profileId: string;
  reason?: HumanTaskReason;
  stages: AssistedObservationStageTemplate[];
  safetyNotes: string[];
};

const safetyNotes = [
  "Do not enter or store field values.",
  "Stop at Cloudflare, CAPTCHA, slider, email, MFA, liveness, KYC, or POA checkpoints.",
  "Record only labels, requirement schema, document types, blocker status, and redacted notes.",
];

const genericStages: AssistedObservationStageTemplate[] = [
  {
    stage: "signup",
    title: "Signup entry",
    requiredFieldHints: ["email", "password", "country of residence"],
    documentHints: [],
    blockerHints: ["defensive verification", "email verification", "manual review"],
    operatorGuidance: ["Capture visible required field labels only.", "Do not submit account creation automatically."],
  },
  {
    stage: "profile",
    title: "Profile details",
    requiredFieldHints: ["name", "date of birth", "phone", "address", "tax residency"],
    documentHints: [],
    blockerHints: ["profile form", "country restriction", "manual review"],
    operatorGuidance: ["Record field schema and country restrictions without values."],
  },
  {
    stage: "suitability",
    title: "Suitability",
    requiredFieldHints: ["trading experience", "employment status", "income range", "risk acknowledgement"],
    documentHints: [],
    blockerHints: ["suitability questionnaire", "appropriateness warning"],
    operatorGuidance: ["Record question themes and whether a warning or restriction appears."],
  },
  {
    stage: "kyc",
    title: "Identity verification",
    requiredFieldHints: ["identity document", "issuing country", "document number"],
    documentHints: ["passport", "national id", "driver license"],
    blockerHints: ["identity upload", "liveness", "manual KYC review"],
    operatorGuidance: ["Record requested document types only; do not store document data."],
  },
  {
    stage: "poa",
    title: "Proof of address",
    requiredFieldHints: ["address verification", "document date", "issuing institution"],
    documentHints: ["utility bill", "bank statement", "government letter"],
    blockerHints: ["proof of address upload", "manual POA review"],
    operatorGuidance: ["Record accepted POA document types and recency requirements only."],
  },
  {
    stage: "deposit-gate",
    title: "Deposit gate",
    requiredFieldHints: ["minimum deposit", "payment method", "verification required before deposit"],
    documentHints: [],
    blockerHints: ["deposit disabled", "verification required", "jurisdiction restriction"],
    operatorGuidance: ["Record whether deposit is available before KYC/POA completion."],
  },
];

const plus500Stages: AssistedObservationStageTemplate[] = [
  mergeStage("signup", {
    requiredFieldHints: ["email", "password", "country of residence", "terms acknowledgement"],
    blockerHints: ["signup preflight", "email verification", "manual review"],
    operatorGuidance: ["Start from the Plus500 preflight handoff URL and record visible signup labels only."],
  }),
  mergeStage("profile", {
    requiredFieldHints: ["personal details", "phone", "residential address", "tax residency"],
    blockerHints: ["profile completion", "country restriction"],
  }),
  mergeStage("suitability", {
    requiredFieldHints: ["CFD experience", "financial knowledge", "source of funds", "risk acknowledgement"],
    blockerHints: ["appropriateness warning", "restricted leverage", "manual review"],
  }),
  mergeStage("kyc", {
    documentHints: ["passport", "national id", "driver license", "selfie or liveness check"],
    blockerHints: ["identity verification", "liveness", "manual KYC review"],
  }),
  mergeStage("poa", {
    documentHints: ["utility bill", "bank statement", "official address document"],
    blockerHints: ["proof of address", "address mismatch", "manual POA review"],
  }),
  mergeStage("deposit-gate", {
    requiredFieldHints: ["payment method availability", "minimum deposit", "verification-before-deposit state"],
    blockerHints: ["deposit locked until verification", "payment method unavailable", "jurisdiction restriction"],
  }),
];

const brokerTemplates = new Map<string, Omit<AssistedObservationTemplate, "reason">>([
  ["plus500", {
    brokerId: "plus500",
    brokerName: "Plus500",
    profileId: "plus500-cfd-onboarding-v1",
    stages: plus500Stages,
    safetyNotes,
  }],
]);

export function getAssistedObservationTemplate(input: {
  brokerId: string;
  brokerName?: string;
  reason?: HumanTaskReason;
}): AssistedObservationTemplate {
  const profile = getBrokerScriptProfile(input.brokerId);
  const template = brokerTemplates.get(input.brokerId.toLowerCase()) ?? (profile.brokerId !== "generic"
    ? createTemplateFromProfile(profile, input.brokerName)
    : {
    brokerId: input.brokerId,
    brokerName: input.brokerName ?? input.brokerId,
    profileId: "generic-onboarding-v1",
    stages: genericStages,
    safetyNotes,
  });

  return {
    ...template,
    reason: input.reason,
    stages: filterStagesForReason(template.stages, input.reason),
  };
}

function createTemplateFromProfile(
  profile: BrokerScriptProfile,
  brokerName?: string,
): Omit<AssistedObservationTemplate, "reason"> {
  return {
    brokerId: profile.brokerId,
    brokerName: brokerName ?? profile.name.replace(/\s+CFD onboarding profile$/, ""),
    profileId: profile.id,
    stages: genericStages.map((stage) => mergeStageFromDeepFlowHint(stage, profile.deepFlowHints)),
    safetyNotes,
  };
}

function mergeStageFromDeepFlowHint(
  stageTemplate: AssistedObservationStageTemplate,
  hints: DeepFlowStageHint[],
): AssistedObservationStageTemplate {
  const hint = hints.find((item) => item.stage === stageTemplate.stage);
  if (!hint) {
    return stageTemplate;
  }

  return {
    ...stageTemplate,
    requiredFieldHints: mergeUnique(stageTemplate.requiredFieldHints, hint.fieldMatches),
    documentHints: mergeUnique(stageTemplate.documentHints, documentHintsFromDeepFlowHint(hint)),
    blockerHints: mergeUnique(stageTemplate.blockerHints, hint.textMatches, hint.urlIncludes),
  };
}

function documentHintsFromDeepFlowHint(hint: DeepFlowStageHint) {
  const candidates = [...hint.textMatches, ...hint.fieldMatches];
  return candidates.filter((value) =>
    /passport|national id|driver|proof of identity|identity document|government identity document|proof of address|utility bill|bank statement/i.test(value)
  );
}

function filterStagesForReason(stages: AssistedObservationStageTemplate[], reason?: HumanTaskReason) {
  if (!reason) {
    return stages;
  }

  const preferredStage = reasonToStage(reason);
  if (!preferredStage) {
    return stages;
  }

  return [
    ...stages.filter((stage) => stage.stage === preferredStage),
    ...stages.filter((stage) => stage.stage !== preferredStage),
  ];
}

function reasonToStage(reason: HumanTaskReason): FlowStage | undefined {
  if (reason === "email") {
    return "email-verification";
  }
  if (reason === "kyc" || reason === "poa") {
    return reason;
  }
  if (reason === "manual-review") {
    return "signup";
  }
  return undefined;
}

function mergeStage(
  stage: FlowStage,
  patch: Partial<Pick<AssistedObservationStageTemplate, "requiredFieldHints" | "documentHints" | "blockerHints" | "operatorGuidance">>,
): AssistedObservationStageTemplate {
  const base = genericStages.find((item) => item.stage === stage);
  if (!base) {
    throw new Error(`Unknown assisted observation stage: ${stage}`);
  }

  return {
    ...base,
    requiredFieldHints: patch.requiredFieldHints ?? base.requiredFieldHints,
    documentHints: patch.documentHints ?? base.documentHints,
    blockerHints: patch.blockerHints ?? base.blockerHints,
    operatorGuidance: [...base.operatorGuidance, ...(patch.operatorGuidance ?? [])],
  };
}

function mergeUnique(...lists: string[][]) {
  return [...new Set(lists.flat())];
}
