import type { FlowStage, HumanTaskReason } from "@/lib/types";

export type SignupCandidate = {
  text: string;
  href: string;
};

export type MatchedSignupCandidate = SignupCandidate & {
  matchedBy: "profile" | "generic";
  matchedHint?: string;
};

export type OnboardingEntryHint = {
  id: string;
  textMatches: string[];
  hrefIncludes: string[];
  stage: Extract<FlowStage, "signup">;
};

export type BrokerScriptProfile = {
  id: string;
  brokerId: string;
  name: string;
  version: string;
  signupCandidates: OnboardingEntryHint[];
  onboardingEntryHints: OnboardingEntryHint[];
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

const genericProfile: BrokerScriptProfile = {
  id: "generic-onboarding-v1",
  brokerId: "generic",
  name: "Generic onboarding profile",
  version: "v1",
  signupCandidates: genericSignupCandidates,
  onboardingEntryHints: genericSignupCandidates,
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
  const profileMatch = findProfileCandidate(profile, candidates);
  if (profileMatch) {
    return profileMatch;
  }

  const genericMatch = findProfileCandidate(genericProfile, candidates);
  return genericMatch
    ? {
        text: genericMatch.text,
        href: genericMatch.href,
        matchedBy: "generic",
        matchedHint: genericMatch.matchedHint,
      }
    : undefined;
}

export function shouldHandoffAtSignup(profile: BrokerScriptProfile) {
  return profile.assistedSignupHandoff;
}

function findProfileCandidate(profile: BrokerScriptProfile, candidates: SignupCandidate[]) {
  for (const hint of profile.onboardingEntryHints) {
    const match = candidates
      .map((candidate) => ({ candidate, score: scoreCandidateForHint(candidate, hint) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)[0]?.candidate;
    if (match) {
      return {
        ...match,
        matchedBy: profile.id === genericProfile.id ? "generic" : "profile",
        matchedHint: hint.id,
      } satisfies MatchedSignupCandidate;
    }
  }
  return undefined;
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
    assistedSignupHandoff: Boolean(hint.assistedSignupHandoff),
    operatorGuidance: hint.assistedSignupHandoff
      ? [
          ...genericProfile.operatorGuidance,
          "When the signup entry is found, pause for an authorized operator to continue in the same browser session.",
        ]
      : genericProfile.operatorGuidance,
  };
}
