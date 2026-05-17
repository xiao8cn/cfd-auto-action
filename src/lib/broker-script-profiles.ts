import type { FlowStage, HumanTaskReason } from "@/lib/types";

export type SignupCandidate = {
  text: string;
  href: string;
};

export type MatchedSignupCandidate = SignupCandidate & {
  matchedBy: "profile" | "generic";
  matchedHint?: string;
};

export type RankedSignupCandidate = MatchedSignupCandidate & {
  score: number;
};

export type OnboardingEntryHint = {
  id: string;
  textMatches: string[];
  hrefIncludes: string[];
  stage: Extract<FlowStage, "signup">;
};

export type DeepFlowStageHint = {
  id: string;
  stage: Exclude<FlowStage, "source-monitor" | "official-site" | "email-verification">;
  urlIncludes: string[];
  textMatches: string[];
  fieldMatches: string[];
  sensitive: boolean;
  brokerSpecific: boolean;
};

type DeepFlowStagePatch = {
  stage: DeepFlowStageHint["stage"];
  urlIncludes?: string[];
  textMatches?: string[];
  fieldMatches?: string[];
  sensitive?: boolean;
};

export type BrokerScriptProfile = {
  id: string;
  brokerId: string;
  name: string;
  version: string;
  signupCandidates: OnboardingEntryHint[];
  onboardingEntryHints: OnboardingEntryHint[];
  deepFlowHints: DeepFlowStageHint[];
  defensiveCheckpoints: HumanTaskReason[];
  assistedStages: FlowStage[];
  sensitiveStages: FlowStage[];
  assistedSignupHandoff: boolean;
  disallowedActions: string[];
  operatorGuidance: string[];
};

const defensiveCheckpoints: HumanTaskReason[] = ["cloudflare", "captcha", "slider", "email", "mfa", "liveness", "kyc", "poa"];
const assistedStages: FlowStage[] = ["profile", "suitability", "kyc", "poa", "deposit-gate"];
const sensitiveStages: FlowStage[] = ["kyc", "poa"];
const disallowedActions = ["captcha-solving-service", "verification-bypass", "synthetic-identity-submission"];

const genericSignupCandidates: OnboardingEntryHint[] = [
  {
    id: "generic-open-account",
    textMatches: ["open account", "create account", "sign up", "signup", "register", "join now", "start trading", "trade now"],
    hrefIncludes: ["register", "signup", "sign-up", "open-account", "account/open", "real-account"],
    stage: "signup",
  },
];

const genericDeepFlowHints: DeepFlowStageHint[] = [
  {
    id: "generic-profile",
    stage: "profile",
    urlIncludes: ["profile", "personal", "details", "account"],
    textMatches: ["personal details", "date of birth", "country of residence", "complete your profile"],
    fieldMatches: ["first name", "last name", "date of birth", "country of residence"],
    sensitive: false,
    brokerSpecific: false,
  },
  {
    id: "generic-suitability",
    stage: "suitability",
    urlIncludes: ["questionnaire", "suitability", "appropriateness", "experience"],
    textMatches: ["trading experience", "risk tolerance", "source of funds", "employment status", "financial knowledge"],
    fieldMatches: ["trading experience", "risk tolerance", "source of funds", "employment status"],
    sensitive: false,
    brokerSpecific: false,
  },
  {
    id: "generic-kyc",
    stage: "kyc",
    urlIncludes: ["kyc", "identity", "verify", "verification", "document"],
    textMatches: ["verify your identity", "passport", "national id", "identity document", "proof of identity"],
    fieldMatches: ["identity document type", "passport", "national id"],
    sensitive: true,
    brokerSpecific: false,
  },
  {
    id: "generic-poa",
    stage: "poa",
    urlIncludes: ["proof-of-address", "address", "poa"],
    textMatches: ["proof of address", "address verification", "utility bill", "bank statement"],
    fieldMatches: ["proof of address", "utility bill", "bank statement"],
    sensitive: true,
    brokerSpecific: false,
  },
  {
    id: "generic-deposit-gate",
    stage: "deposit-gate",
    urlIncludes: ["deposit", "fund", "payment", "cashier"],
    textMatches: ["deposit", "fund your account", "make a payment", "after kyc", "after verification"],
    fieldMatches: ["deposit amount", "payment method"],
    sensitive: false,
    brokerSpecific: false,
  },
];

const genericProfile: BrokerScriptProfile = {
  id: "generic-onboarding-v1",
  brokerId: "generic",
  name: "Generic onboarding profile",
  version: "v1",
  signupCandidates: genericSignupCandidates,
  onboardingEntryHints: genericSignupCandidates,
  deepFlowHints: genericDeepFlowHints,
  defensiveCheckpoints,
  assistedStages,
  sensitiveStages,
  assistedSignupHandoff: false,
  disallowedActions,
  operatorGuidance: [
    "Pause when defensive verification or identity collection appears.",
    "Let an authorized operator complete the checkpoint in the same browser session.",
    "Record only status, required fields, redacted metadata, and analyst notes on sensitive stages.",
  ],
};

const priorityDeepFlowPatches: Record<string, DeepFlowStagePatch[]> = {
  plus500: [
    { stage: "profile", urlIncludes: ["app.plus500.com/account/profile"], textMatches: ["personal details", "residential address", "tax residency"] },
    { stage: "suitability", urlIncludes: ["app.plus500.com/account/questionnaire"], textMatches: ["cfd experience", "financial knowledge", "risk acknowledgement"] },
    { stage: "kyc", urlIncludes: ["app.plus500.com/account/verify/identity"], textMatches: ["identity verification", "verify your identity"] },
    { stage: "poa", urlIncludes: ["app.plus500.com/account/verify/address"], textMatches: ["proof of address", "address verification"] },
    { stage: "deposit-gate", urlIncludes: ["app.plus500.com/deposit"], textMatches: ["deposit locked until verification", "verification-before-deposit state"] },
  ],
  etoro: [
    { stage: "profile", urlIncludes: ["etoro.com/app/onboarding", "etoro.com/app/complete-profile"], textMatches: ["complete your profile", "personal details"] },
    { stage: "suitability", urlIncludes: ["etoro.com/app/appropriateness", "etoro.com/app/questionnaire"], textMatches: ["appropriateness", "trading knowledge", "investment experience"] },
    { stage: "kyc", urlIncludes: ["etoro.com/app/verification"], textMatches: ["proof of identity", "identity verification", "government identity document"] },
    { stage: "poa", urlIncludes: ["etoro.com/app/verification/address"], textMatches: ["proof of address", "address verification"] },
    { stage: "deposit-gate", urlIncludes: ["etoro.com/app/deposit", "etoro.com/app/cashier"], textMatches: ["deposit", "cashier", "verify your account to deposit"] },
  ],
  avatrade: [
    { stage: "profile", urlIncludes: ["my.avatrade.com/account/profile"], textMatches: ["personal details", "account profile"] },
    { stage: "suitability", urlIncludes: ["my.avatrade.com/account/appropriateness"], textMatches: ["appropriateness questionnaire", "financial knowledge", "trading experience"] },
    { stage: "kyc", urlIncludes: ["my.avatrade.com/account/verification", "my.avatrade.com/upload-documents"], textMatches: ["account verification", "proof of identity"] },
    { stage: "poa", urlIncludes: ["my.avatrade.com/account/address-verification"], textMatches: ["proof of address", "utility bill"] },
    { stage: "deposit-gate", urlIncludes: ["my.avatrade.com/deposit"], textMatches: ["deposit", "verification required"] },
  ],
  "fp-markets": [
    { stage: "profile", urlIncludes: ["portal.fpmarkets.com/profile", "portal.fpmarkets.com/register"], textMatches: ["personal information", "account details"] },
    { stage: "suitability", urlIncludes: ["portal.fpmarkets.com/questionnaire"], textMatches: ["trading experience", "financial situation"] },
    { stage: "kyc", urlIncludes: ["portal.fpmarkets.com/verification/identity"], textMatches: ["identity verification", "proof of identity"] },
    { stage: "poa", urlIncludes: ["portal.fpmarkets.com/verification/address"], textMatches: ["proof of address", "address verification"] },
    { stage: "deposit-gate", urlIncludes: ["portal.fpmarkets.com/funding", "portal.fpmarkets.com/funding/deposit"], textMatches: ["funding", "deposit locked until identity verification"] },
  ],
  "fusion-markets": [
    { stage: "profile", urlIncludes: ["hub.fusionmarkets.com/profile", "hub.fusionmarkets.com/register"], textMatches: ["personal details", "account details"] },
    { stage: "suitability", urlIncludes: ["hub.fusionmarkets.com/questionnaire"], textMatches: ["trading experience", "risk profile"] },
    { stage: "kyc", urlIncludes: ["hub.fusionmarkets.com/verification/identity"], textMatches: ["proof of identity", "identity verification"] },
    { stage: "poa", urlIncludes: ["hub.fusionmarkets.com/verification/address"], textMatches: ["hub address verification", "proof of address"] },
    { stage: "deposit-gate", urlIncludes: ["hub.fusionmarkets.com/deposits", "hub.fusionmarkets.com/funding"], textMatches: ["deposit", "funding", "verification required"] },
  ],
  "blackbull-markets": [
    { stage: "profile", urlIncludes: ["secure.blackbull.com/profile", "client.blackbull.com/profile"], textMatches: ["client portal profile", "personal details"] },
    { stage: "suitability", urlIncludes: ["secure.blackbull.com/questionnaire", "client.blackbull.com/questionnaire"], textMatches: ["client portal questionnaire", "trading experience"] },
    { stage: "kyc", urlIncludes: ["secure.blackbull.com/verification/identity", "client.blackbull.com/verification/identity"], textMatches: ["client portal identity verification", "proof of identity"] },
    { stage: "poa", urlIncludes: ["secure.blackbull.com/verification/address", "client.blackbull.com/verification/address"], textMatches: ["client portal address verification", "proof of address"] },
    { stage: "deposit-gate", urlIncludes: ["secure.blackbull.com/funding", "client.blackbull.com/deposit"], textMatches: ["funding", "deposit locked until verification"] },
  ],
  pepperstone: [
    { stage: "profile", urlIncludes: ["secure.pepperstone.com/profile", "client.pepperstone.com/profile"], textMatches: ["secure client area profile", "personal details"] },
    { stage: "suitability", urlIncludes: ["secure.pepperstone.com/questionnaire", "client.pepperstone.com/questionnaire"], textMatches: ["secure client area questionnaire", "trading experience"] },
    { stage: "kyc", urlIncludes: ["secure.pepperstone.com/identity", "client.pepperstone.com/verification/identity"], textMatches: ["secure client area identity", "identity verification"] },
    { stage: "poa", urlIncludes: ["secure.pepperstone.com/address", "client.pepperstone.com/verification/address"], textMatches: ["secure client area address verification", "proof of address"] },
    { stage: "deposit-gate", urlIncludes: ["secure.pepperstone.com/funding", "client.pepperstone.com/deposit"], textMatches: ["funding", "deposit available after verification"] },
  ],
  "global-prime": [
    { stage: "profile", urlIncludes: ["client.globalprime.com/profile", "portal.globalprime.com/profile"], textMatches: ["client portal profile", "personal details"] },
    { stage: "suitability", urlIncludes: ["client.globalprime.com/questionnaire", "portal.globalprime.com/questionnaire"], textMatches: ["client portal questionnaire", "trading experience"] },
    { stage: "kyc", urlIncludes: ["client.globalprime.com/verification/identity", "portal.globalprime.com/verification/identity"], textMatches: ["client portal identity verification", "proof of identity"] },
    { stage: "poa", urlIncludes: ["client.globalprime.com/verification/address", "portal.globalprime.com/verification/address"], textMatches: ["client portal address verification", "proof of address"] },
    { stage: "deposit-gate", urlIncludes: ["client.globalprime.com/funding", "portal.globalprime.com/deposit"], textMatches: ["funding", "deposit locked until verification"] },
  ],
  xm: [
    { stage: "profile", urlIncludes: ["my.xm.com/members-area/profile", "members.xm.com/profile"], textMatches: ["members area profile", "personal details"] },
    { stage: "suitability", urlIncludes: ["my.xm.com/members-area/questionnaire", "members.xm.com/questionnaire"], textMatches: ["members area questionnaire", "trading experience"] },
    { stage: "kyc", urlIncludes: ["my.xm.com/members-area/verification/identity", "members.xm.com/verification/identity"], textMatches: ["members area identity verification", "proof of identity"] },
    { stage: "poa", urlIncludes: ["my.xm.com/members-area/verification/address", "members.xm.com/verification/address"], textMatches: ["members area address verification", "proof of address"] },
    { stage: "deposit-gate", urlIncludes: ["my.xm.com/members-area/deposit", "members.xm.com/deposit"], textMatches: ["members area deposit", "deposit after account validation"] },
  ],
  activtrades: [
    { stage: "profile", urlIncludes: ["my.activtrades.com/secure-area/profile", "secure.activtrades.com/profile"], textMatches: ["secure area profile", "personal details"] },
    { stage: "suitability", urlIncludes: ["my.activtrades.com/secure-area/questionnaire", "secure.activtrades.com/questionnaire"], textMatches: ["secure area questionnaire", "appropriateness"] },
    { stage: "kyc", urlIncludes: ["my.activtrades.com/secure-area/verification/identity", "secure.activtrades.com/verification/identity"], textMatches: ["secure area identity verification", "proof of identity"] },
    { stage: "poa", urlIncludes: ["my.activtrades.com/secure-area/verification/address", "secure.activtrades.com/verification/address"], textMatches: ["secure area address verification", "proof of address"] },
    { stage: "deposit-gate", urlIncludes: ["my.activtrades.com/secure-area/deposit", "secure.activtrades.com/funding"], textMatches: ["secure area deposit", "verification required"] },
  ],
  axi: [
    { stage: "profile", urlIncludes: ["client.axi.com/profile", "portal.axi.com/profile"], textMatches: ["client portal profile", "personal details"] },
    { stage: "suitability", urlIncludes: ["client.axi.com/questionnaire", "portal.axi.com/questionnaire"], textMatches: ["client portal trading questionnaire", "trading experience"] },
    { stage: "kyc", urlIncludes: ["client.axi.com/verification/identity", "portal.axi.com/verification/identity"], textMatches: ["client portal identity verification", "proof of identity"] },
    { stage: "poa", urlIncludes: ["client.axi.com/verification/address", "portal.axi.com/verification/address"], textMatches: ["client portal address verification", "proof of address"] },
    { stage: "deposit-gate", urlIncludes: ["client.axi.com/funding", "portal.axi.com/deposit"], textMatches: ["client portal deposit", "deposit locked until verification"] },
  ],
};

const profiles: BrokerScriptProfile[] = [
  createCfdProfile("fusion-markets", "Fusion Markets", {
    candidates: [
      {
        id: "fusion-markets-hub-signup",
        textMatches: ["get a live account", "create an account", "start trading"],
        hrefIncludes: ["hub.fusionmarkets.com/auth/sign-up", "sign-up"],
        stage: "signup",
      },
      {
        id: "fusion-markets-client-portal-register",
        textMatches: ["register", "create account", "client portal"],
        hrefIncludes: ["hub.fusionmarkets.com", "sign-up", "register"],
        stage: "signup",
      },
    ],
  }),
  createCfdProfile("fp-markets", "FP Markets", {
    candidates: [
      {
        id: "fp-markets-open-live-account",
        textMatches: ["open live", "open live account", "open account", "start trading"],
        hrefIncludes: ["fpmarkets.com", "open-live", "register", "account"],
        stage: "signup",
      },
      {
        id: "fp-markets-registration",
        textMatches: ["register", "create account", "join now"],
        hrefIncludes: ["fpmarkets.com", "register", "signup", "live-account"],
        stage: "signup",
      },
    ],
  }),
  createCfdProfile("blackbull-markets", "BlackBull Markets", {
    textMatches: ["open account", "start trading", "create account"],
    hrefIncludes: ["blackbull.com", "register", "account"],
  }),
  createCfdProfile("pepperstone", "Pepperstone", {
    textMatches: ["join now", "open account", "start trading"],
    hrefIncludes: ["pepperstone.com", "join", "open-account", "account"],
  }),
  createCfdProfile("global-prime", "Global Prime", {
    textMatches: ["open account", "start trading", "apply now"],
    hrefIncludes: ["globalprime.com", "open-account", "register"],
  }),
  createCfdProfile("xm", "XM", {
    textMatches: ["open account", "open real account", "register"],
    hrefIncludes: ["xm.com", "real-account", "register", "member"],
  }),
  createCfdProfile("etoro", "eToro", {
    textMatches: ["join now", "sign up", "start investing", "trade now"],
    hrefIncludes: ["etoro.com", "signup", "join", "register"],
    hintId: "etoro-join-now",
    assistedSignupHandoff: true,
  }),
  createCfdProfile("avatrade", "AvaTrade", {
    textMatches: ["register", "open account", "start trading"],
    hrefIncludes: ["my.avatrade.com", "register", "trading-account", "open-account"],
    hintId: "avatrade-register",
    assistedSignupHandoff: true,
  }),
  createCfdProfile("activtrades", "ActivTrades", {
    textMatches: ["open account", "start trading", "register"],
    hrefIncludes: ["activtrades.com", "open-account", "register"],
  }),
  createCfdProfile("axi", "Axi", {
    textMatches: ["open account", "start trading", "join now"],
    hrefIncludes: ["axi.com", "open-account", "register"],
  }),
  createCfdProfile("plus500", "Plus500", {
    assistedSignupHandoff: true,
    candidates: [
      {
        id: "plus500-start-trading",
        textMatches: ["start trading", "trade now", "open account"],
        hrefIncludes: ["plus500.com", "trading", "signup", "register"],
        stage: "signup",
      },
      {
        id: "plus500-register-app",
        textMatches: ["create account", "sign up", "signup", "login"],
        hrefIncludes: ["plus500.com", "app.plus500.com", "register", "signup"],
        stage: "signup",
      },
    ],
  }),
];

const profileByBrokerId = new Map(profiles.map((profile) => [profile.brokerId, profile]));

export function getBrokerScriptProfile(brokerId: string) {
  return profileByBrokerId.get(brokerId.toLowerCase()) ?? genericProfile;
}

export function selectSignupCandidateForProfile(
  profile: BrokerScriptProfile,
  candidates: SignupCandidate[],
): MatchedSignupCandidate | undefined {
  const [candidate] = rankSignupCandidatesForProfile(profile, candidates);
  return candidate
    ? {
        text: candidate.text,
        href: candidate.href,
        matchedBy: candidate.matchedBy,
        matchedHint: candidate.matchedHint,
      }
    : undefined;
}

export function rankSignupCandidatesForProfile(
  profile: BrokerScriptProfile,
  candidates: SignupCandidate[],
): RankedSignupCandidate[] {
  const profileMatches = rankProfileCandidates(profile, candidates);
  const genericMatches = rankProfileCandidates(genericProfile, candidates)
    .map((candidate) => ({
      ...candidate,
      matchedBy: "generic" as const,
    }));

  return [...profileMatches, ...genericMatches]
    .sort((a, b) => {
      const priority = (candidate: RankedSignupCandidate) => candidate.matchedBy === "profile" ? 1 : 0;
      return priority(b) - priority(a) || b.score - a.score;
    })
    .filter((candidate, index, list) =>
      list.findIndex((item) => item.href === candidate.href && item.text === candidate.text) === index
    );
}

export function shouldHandoffAtSignup(profile: BrokerScriptProfile) {
  return profile.assistedSignupHandoff;
}

function rankProfileCandidates(profile: BrokerScriptProfile, candidates: SignupCandidate[]) {
  return profile.onboardingEntryHints
    .flatMap((hint) =>
      candidates
        .filter((candidate) => !isDisqualifiedSignupCandidate(candidate))
        .map((candidate) => ({
          ...candidate,
          score: scoreCandidateForHint(candidate, hint),
          matchedBy: profile.id === genericProfile.id ? "generic" as const : "profile" as const,
          matchedHint: hint.id,
        }))
        .filter((candidate) => candidate.score > 0)
    )
    .sort((a, b) => b.score - a.score);
}

function isDisqualifiedSignupCandidate(candidate: SignupCandidate) {
  const text = candidate.text.toLowerCase();
  const href = candidate.href.toLowerCase();
  const haystack = `${text} ${href}`;

  if (!text.trim() && isRootHref(href)) {
    return true;
  }

  return /academy|course|education|tutorial|webinar|ebook|blog|news|review|career/.test(haystack)
    || /partner|affiliate|introducing-broker|ib-program/.test(haystack)
    || /what-is|how-to|learn|glossary|instrument|market-analysis/.test(haystack)
    || /\b(forex|cfd|stock|commodity|indices|futures|options) trading\b/.test(text);
}

function isRootHref(href: string) {
  try {
    const url = new URL(href);
    return url.pathname === "/" || url.pathname === "";
  } catch {
    return href === "/" || href === "";
  }
}

function scoreCandidateForHint(candidate: SignupCandidate, hint: OnboardingEntryHint) {
  const text = candidate.text.toLowerCase();
  const href = candidate.href.toLowerCase();
  const haystack = `${candidate.text} ${candidate.href}`.toLowerCase();
  const textScore = hint.textMatches.filter((pattern) => haystack.includes(pattern.toLowerCase()) || text.includes(pattern.toLowerCase())).length * 2;
  const hrefScore = hint.hrefIncludes.filter((pattern) => href.includes(pattern.toLowerCase())).length * 3;
  return textScore + hrefScore;
}

function createCfdProfile(
  brokerId: string,
  brokerName: string,
  hint: {
    textMatches?: string[];
    hrefIncludes?: string[];
    hintId?: string;
    candidates?: OnboardingEntryHint[];
    deepFlowHints?: DeepFlowStageHint[];
    assistedSignupHandoff?: boolean;
  },
): BrokerScriptProfile {
  const signupCandidates = hint.candidates ?? createDefaultSignupCandidates(brokerId, hint);

  return {
    ...genericProfile,
    id: `${brokerId}-cfd-onboarding-v1`,
    brokerId,
    name: `${brokerName} CFD onboarding profile`,
    signupCandidates,
    onboardingEntryHints: signupCandidates,
    deepFlowHints: hint.deepFlowHints ?? createCfdDeepFlowHints(brokerId, priorityDeepFlowPatches[brokerId]),
    assistedSignupHandoff: hint.assistedSignupHandoff ?? true,
    operatorGuidance: (hint.assistedSignupHandoff ?? true)
      ? [
          ...genericProfile.operatorGuidance,
          "When the signup entry is found, pause for an authorized operator to continue in the same browser session.",
        ]
      : genericProfile.operatorGuidance,
  };
}

function createDefaultSignupCandidates(
  brokerId: string,
  hint: {
    textMatches?: string[];
    hrefIncludes?: string[];
    hintId?: string;
  },
): OnboardingEntryHint[] {
  return [
    {
      id: hint.hintId ?? `${brokerId}-entry`,
      textMatches: hint.textMatches ?? [],
      hrefIncludes: hint.hrefIncludes ?? [],
      stage: "signup",
    },
    {
      id: `${brokerId}-client-portal-register`,
      textMatches: ["register", "create account", "client portal", "secure area", "members area"],
      hrefIncludes: ["register", "signup", "portal", "client", "secure", "members"],
      stage: "signup",
    },
  ];
}

function createCfdDeepFlowHints(brokerId: string, patches: DeepFlowStagePatch[] = []): DeepFlowStageHint[] {
  const patchesByStage = new Map(patches.map((patch) => [patch.stage, patch]));
  return genericDeepFlowHints.map((hint) => ({
    ...hint,
    id: `${brokerId}-${hint.stage}`,
    urlIncludes: mergeUnique(hint.urlIncludes, [brokerId], patchesByStage.get(hint.stage)?.urlIncludes),
    textMatches: mergeUnique(hint.textMatches, patchesByStage.get(hint.stage)?.textMatches),
    fieldMatches: mergeUnique(hint.fieldMatches, patchesByStage.get(hint.stage)?.fieldMatches),
    sensitive: patchesByStage.get(hint.stage)?.sensitive ?? hint.sensitive,
    brokerSpecific: patchesByStage.has(hint.stage),
  }));
}

function mergeUnique(...lists: Array<string[] | undefined>) {
  return [...new Set(lists.flatMap((list) => list ?? []))];
}
