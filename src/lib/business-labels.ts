import type { BusinessSnapshotJson } from "@/lib/types";

export type BusinessLabelTextInput = {
  bodyText: string;
  fieldHints?: string[];
};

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

export function businessLabelsFromPageText(input: BusinessLabelTextInput) {
  const labels = new Set<string>();
  const text = normalizeComparableText(input.bodyText);

  for (const hint of input.fieldHints ?? []) {
    addSemanticLabelsFromFieldHint(labels, normalizeComparableText(hint));
    const field = normalizeFieldHint(hint);
    if (!field) {
      continue;
    }
    const prefix = /\boptional\b|\(optional\)|not required/i.test(hint) ? "optional-field" : "required-field";
    labels.add(`${prefix}:${field}`);
  }

  for (const [field, pattern] of commonFieldPatterns) {
    if (pattern.test(text) && !hasFieldLabel(labels, field)) {
      labels.add(`required-field:${field}`);
    }
  }

  addTextMatches(labels, "account-type", text, [
    ["individual", /\bindividual\b/],
    ["professional", /\bprofessional\b/],
    ["retail", /\bretail\b/],
    ["corporate", /\bcorporate\b|\bcompany account\b/],
    ["demo", /\bdemo\b/],
  ]);
  addTextMatches(labels, "suitability-question", text, [
    ["trading experience", /\btrading experience\b|\bexperience trading\b/],
    ["risk tolerance", /\brisk tolerance\b|\brisk appetite\b/],
    ["employment status", /\bemployment status\b|\bemployment\b/],
    ["source of funds", /\bsource of funds\b|\bfunding source\b/],
    ["income", /\bincome\b|\bannual earnings\b/],
    ["net worth", /\bnet worth\b|\bfinancial assets\b/],
  ]);
  addTextMatches(labels, "document-requested", text, [
    ["passport", /\bpassport\b/],
    ["national id", /\bnational id\b|\bnational identity\b/],
    ["driver license", /\bdriver'?s licence\b|\bdriver'?s license\b|\bdriver licence\b|\bdriver license\b/],
    ["government identity document", /\bgovernment identity document\b|\bidentity document\b|\bproof of identity\b/],
    ["proof of address", /\bproof of address\b|\baddress verification\b/],
    ["utility bill", /\butility bill\b/],
    ["bank statement", /\bbank statement\b/],
  ]);

  const depositGate = classifyDepositGate(text);
  if (depositGate) {
    labels.add(`deposit-gate:${depositGate}`);
  }

  for (const country of detectCountryRestrictions(input.bodyText)) {
    labels.add(`country-restriction:${country}`);
  }

  return [...labels].sort();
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

const commonFieldPatterns: Array<[string, RegExp]> = [
  ["email", /\bemail address\b|\bemail\b/],
  ["password", /\bpassword\b/],
  ["country of residence", /\bcountry of residence\b|\bresidence country\b/],
  ["phone number", /\bphone number\b|\bmobile number\b|\btelephone\b/],
];

function normalizeFieldHint(value: string) {
  const normalized = normalizeComparableText(value)
    .replace(/\*/g, "")
    .replace(/\b(required|optional|enter|your|select|choose|please)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return undefined;
  }
  if (isTechnicalOrConsentControl(normalized)) {
    return undefined;
  }
  if (isOptionOnlyValue(normalized)) {
    return undefined;
  }
  if (/\be-?mail\b/.test(normalized)) {
    return "email";
  }
  if (/\bpassword\b/.test(normalized)) {
    return "password";
  }
  if (/\bcountry of residence\b|\bresidence country\b/.test(normalized)) {
    return "country of residence";
  }
  if (/\bcountry\b/.test(normalized)) {
    return "country";
  }
  if (/\bphone\b|\bmobile\b|\btelephone\b/.test(normalized)) {
    return "phone number";
  }
  if (/\bfirst name\b/.test(normalized)) {
    return "first name";
  }
  if (/\blast name\b/.test(normalized)) {
    return "last name";
  }
  if (/\bdate of birth\b|\bbirth date\b|\bdob\b/.test(normalized)) {
    return "date of birth";
  }
  return normalized.length <= 80 ? normalized : undefined;
}

function isTechnicalOrConsentControl(value: string) {
  return /\bcookie\b/.test(value)
    || /\brecaptcha\b|\bg-recaptcha\b|\bhcaptcha\b|\bcaptcha\b/.test(value)
    || /\blanguage\s*selection\b|\blanguageselection\b/.test(value)
    || /\bkeep me logged in\b|\bremember me\b/.test(value)
    || /\bterms and conditions\b|\bi confirm i am over 18\b|\bprivacy policy\b/.test(value)
    || /\btoggle confidential visibility\b|\bshow password\b|\bhide password\b/.test(value)
    || /\bsearch for an instrument\b|\binstrument search\b|\bsearch instrument\b/.test(value)
    || /\bsend otp\b|\bsend code\b|\bresend\b/.test(value)
    || /^checkbox label$/.test(value)
    || /\bperformance and functionality\b/.test(value)
    || /\btargeting\b/.test(value);
}

function isOptionOnlyValue(value: string) {
  return optionOnlyValues.has(value);
}

const optionOnlyValues = new Set([
  "account type",
  "account types",
  "individual",
  "corporate",
  "professional",
  "retail",
  "demo",
  "male",
  "female",
  "male female other",
  "other",
  "aland islands",
  "åland islands",
  "argentina",
  "australia",
  "algeria",
  "andorra",
  "angola",
  "anguilla",
  "antarctica",
  "antigua and barbuda",
  "armenia",
  "aruba",
  "azerbaijan",
  "bahamas",
  "bahrain",
  "bangladesh",
  "barbados",
  "belize",
  "benin",
  "bermuda",
  "bhutan",
  "bolivia, plurinational state of",
  "bonaire, sint eustatius and saba",
  "bosnia and herzegovina",
  "botswana",
  "bouvet island",
  "brazil",
  "british indian ocean territory",
  "brunei darussalam",
  "burkina faso",
  "burundi",
  "cambodia",
  "cameroon",
  "cape verde",
  "cayman islands",
  "chad",
  "chile",
  "christmas island",
  "cocos (keeling) islands",
  "colombia",
  "comoros",
  "congo",
  "congo, the democratic republic of the",
  "cook islands",
  "costa rica",
  "cote d'ivoire",
]);

function normalizeComparableText(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function hasFieldLabel(labels: Set<string>, field: string) {
  return labels.has(`required-field:${field}`) || labels.has(`optional-field:${field}`);
}

function addSemanticLabelsFromFieldHint(labels: Set<string>, field: string) {
  addTextMatches(labels, "account-type", field, [
    ["individual", /\bindividual\b/],
    ["professional", /\bprofessional\b/],
    ["retail", /\bretail\b/],
    ["corporate", /\bcorporate\b|\bcompany account\b/],
    ["demo", /\bdemo\b/],
  ]);
  addTextMatches(labels, "suitability-question", field, [
    ["trading experience", /\btrading experience\b|\bexperience trading\b|\bcfd experience\b/],
    ["risk tolerance", /\brisk tolerance\b|\brisk appetite\b|\brisk acknowledgement\b/],
    ["employment status", /\bemployment status\b|\bemployment\b/],
    ["source of funds", /\bsource of funds\b|\bfunding source\b/],
    ["income", /\bincome\b|\bannual earnings\b/],
    ["net worth", /\bnet worth\b|\bfinancial assets\b/],
    ["financial knowledge", /\bfinancial knowledge\b/],
  ]);
  addTextMatches(labels, "document-requested", field, [
    ["passport", /\bpassport\b/],
    ["national id", /\bnational id\b|\bnational identity\b/],
    ["driver license", /\bdriver'?s licence\b|\bdriver'?s license\b|\bdriver licence\b|\bdriver license\b/],
    ["government identity document", /\bgovernment identity document\b|\bidentity document\b|\bproof of identity\b/],
    ["proof of address", /\bproof of address\b|\baddress verification\b/],
    ["utility bill", /\butility bill\b/],
    ["bank statement", /\bbank statement\b/],
  ]);
}

function addTextMatches(
  labels: Set<string>,
  prefix: string,
  text: string,
  rules: Array<[string, RegExp]>,
) {
  for (const [label, pattern] of rules) {
    if (pattern.test(text)) {
      labels.add(`${prefix}:${label}`);
    }
  }
}

function classifyDepositGate(text: string) {
  if (!/\bdeposit\b|\bfund your account\b|\bmake a payment\b/.test(text)) {
    return undefined;
  }
  if (/\bafter\b.{0,80}\bproof of address\b|\bproof of address\b.{0,80}\bbefore\b.{0,30}\bdeposit\b/.test(text)) {
    return "after-poa";
  }
  if (/\b(deposit|funding|payment)\b.{0,80}\b(locked|disabled|unavailable)\b.{0,80}\buntil\b.{0,80}\bproof of address\b/.test(text)) {
    return "after-poa";
  }
  if (/\b(locked|disabled|unavailable)\b.{0,80}\buntil\b.{0,80}\bproof of address\b/.test(text)) {
    return "after-poa";
  }
  if (/\bafter\b.{0,80}\b(kyc|verification|verify your identity)\b|\b(kyc|verification|verify your identity)\b.{0,80}\bbefore\b.{0,30}\bdeposit\b/.test(text)) {
    return "after-kyc";
  }
  if (/\b(deposit|funding|payment)\b.{0,80}\b(locked|disabled|unavailable)\b.{0,80}\buntil\b.{0,80}\b(kyc|identity verification|verification|verify your identity)\b/.test(text)) {
    return "after-kyc";
  }
  if (/\bbefore\b.{0,80}\b(kyc|verification|verify your identity)\b|\bdeposit\b.{0,80}\bbefore\b.{0,30}\b(kyc|verification)\b/.test(text)) {
    return "before-kyc";
  }
  return "unknown";
}

function detectCountryRestrictions(bodyText: string) {
  const restrictions = new Set<string>();
  const text = bodyText.replace(/\s+/g, " ");
  const rules: Array<[string, RegExp]> = [
    ["United States", /\b(?:not available in|not available to|not offered in|does not accept.*from)\s+(?:the\s+)?(?:United States|U\.S\.|US)\b/i],
    ["United States", /\b(?:United States|U\.S\.|US)\s+residents?\s+(?:are\s+)?(?:not accepted|not eligible|restricted)\b/i],
    ["Canada", /\b(?:not available in|not available to|not offered in|does not accept.*from)\s+Canada\b/i],
    ["Australia", /\b(?:not available in|not available to|not offered in|does not accept.*from)\s+Australia\b/i],
    ["United Kingdom", /\b(?:not available in|not available to|not offered in|does not accept.*from)\s+(?:the\s+)?United Kingdom\b/i],
  ];

  for (const [country, pattern] of rules) {
    if (pattern.test(text)) {
      restrictions.add(country);
    }
  }
  return [...restrictions].sort();
}
