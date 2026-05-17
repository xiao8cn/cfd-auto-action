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
  },
  {
    id: "generic-suitability",
    stage: "suitability",
    urlIncludes: ["questionnaire", "suitability", "appropriateness", "experience"],
    textMatches: ["trading experience", "risk tolerance", "source of funds", "employment status", "financial knowledge"],
    fieldMatches: ["trading experience", "risk tolerance", "source of funds", "employment status"],
    sensitive: false,
  },
  {
    id: "generic-kyc",
    stage: "kyc",
    urlIncludes: ["kyc", "identity", "verify", "verification", "document"],
    textMatches: ["verify your identity", "passport", "national id", "identity document", "proof of identity"],
    fieldMatches: ["identity document type", "passport", "national id"],
    sensitive: true,
  },
  {
    id: "generic-poa",
    stage: "poa",
    urlIncludes: ["proof-of-address", "address", "poa"],
    textMatches: ["proof of address", "address verification", "utility bill", "bank statement"],
    fieldMatches: ["proof of address", "utility bill", "bank statement"],
    sensitive: true,
  },
  {
    id: "generic-deposit-gate",
    stage: "deposit-gate",
    urlIncludes: ["deposit", "fund", "payment", "cashier"],
    textMatches: ["deposit", "fund your account", "make a payment", "after kyc", "after verification"],
    fieldMatches: ["deposit amount", "payment method"],
    sensitive: false,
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

const profiles: BrokerScriptProfile[] = [
  createCfdProfile("fusion-markets", "Fusion Markets", {
    candidates: [
      {
        id: "fusion-markets-open-live-account",
        textMatches: ["open live account", "open account", "start trading"],
        hrefIncludes: ["fusionmarkets.com", "register", "live-account", "open-live-account"],
        stage: "signup",
      },
      {
        id: "fusion-markets-client-portal-register",
        textMatches: ["register", "create account", "client portal"],
        hrefIncludes: ["fusionmarkets.com", "account", "portal", "register"],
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
    hrefIncludes: ["avatrade.com", "register", "trading-account", "open-account"],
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
  const signupCandidates = hint.candidates ?? [
    {
      id: hint.hintId ?? `${brokerId}-entry`,
      textMatches: hint.textMatches ?? [],
      hrefIncludes: hint.hrefIncludes ?? [],
      stage: "signup",
    },
  ];

  return {
    ...genericProfile,
    id: `${brokerId}-cfd-onboarding-v1`,
    brokerId,
    name: `${brokerName} CFD onboarding profile`,
    signupCandidates,
    onboardingEntryHints: signupCandidates,
    deepFlowHints: hint.deepFlowHints ?? createCfdDeepFlowHints(brokerId),
    assistedSignupHandoff: hint.assistedSignupHandoff ?? true,
    operatorGuidance: (hint.assistedSignupHandoff ?? true)
      ? [
          ...genericProfile.operatorGuidance,
          "When the signup entry is found, pause for an authorized operator to continue in the same browser session.",
        ]
      : genericProfile.operatorGuidance,
  };
}

function createCfdDeepFlowHints(brokerId: string): DeepFlowStageHint[] {
  return genericDeepFlowHints.map((hint) => ({
    ...hint,
    id: `${brokerId}-${hint.stage}`,
    urlIncludes: [...hint.urlIncludes, brokerId],
  }));
}
