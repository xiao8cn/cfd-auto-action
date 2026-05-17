import { describe, expect, it } from "vitest";
import { getBrokerScriptProfile } from "@/lib/broker-script-profiles";
import {
  buildSignupHandoffPlan,
  classifySignupPreflight,
  createSignupCheckpointObservationStep,
  createSignupPreflightObservationSteps,
  createSignupProfileObservationStep,
  createSignupSuitabilityObservationStep,
  createLiveProbeObservation,
  detectDefensiveCheckpoint,
  resolveSignupCandidateUrl,
  selectSignupCandidate,
  shouldAttemptSamePageSignupClick,
  signupObservationArtifactFileBaseName,
} from "@/lib/live-probe-runner";

describe("live probe runner helpers", () => {
  it("selects account-opening links from page candidates", () => {
    const candidate = selectSignupCandidate([
      { text: "About us", href: "https://broker.test/about" },
      { text: "Open Account", href: "https://broker.test/register" },
    ]);

    expect(candidate).toEqual({
      text: "Open Account",
      href: "https://broker.test/register",
    });
  });

  it("does not invent a signup URL when candidates do not match", () => {
    expect(
      selectSignupCandidate([
        { text: "Pricing", href: "https://broker.test/pricing" },
        { text: "Education", href: "https://broker.test/learn" },
      ]),
    ).toBeUndefined();
  });

  it("uses broker script profiles when selecting signup candidates", () => {
    const candidate = selectSignupCandidate(
      [
        { text: "Open Account", href: "https://example.test/open-account" },
        { text: "Start Trading", href: "https://www.plus500.com/en/trading" },
      ],
      getBrokerScriptProfile("plus500"),
    );

    expect(candidate).toEqual({
      text: "Start Trading",
      href: "https://www.plus500.com/en/trading",
    });
  });

  it("prefers broker-specific signup candidates before generic links", () => {
    const candidate = selectSignupCandidate(
      [
        { text: "Open Account", href: "https://example.test/open-account" },
        { text: "Create Account", href: "https://app.plus500.com/register" },
      ],
      getBrokerScriptProfile("plus500"),
    );

    expect(candidate?.href).toBe("https://app.plus500.com/register");
  });

  it("uses the current page as assisted handoff when signup is a button-only candidate", () => {
    expect(resolveSignupCandidateUrl(
      { text: "Start Trading", href: "" },
      "https://www.plus500.com/",
    )).toBe("https://www.plus500.com/");
    expect(resolveSignupCandidateUrl(
      { text: "Start Trading", href: "javascript:void(0)" },
      "https://www.plus500.com/",
    )).toBe("https://www.plus500.com/");
    expect(resolveSignupCandidateUrl(
      { text: "Start Trading", href: "#" },
      "https://www.plus500.com/",
    )).toBe("https://www.plus500.com/");
  });

  it("attempts a safe same-page signup click only for button-like candidates", () => {
    expect(shouldAttemptSamePageSignupClick(
      { text: "Register Now", href: "" },
      "https://www.avatrade.com/",
      "https://www.avatrade.com/",
    )).toBe(true);
    expect(shouldAttemptSamePageSignupClick(
      { text: "Register Now", href: "#" },
      "https://www.avatrade.com/",
      "https://www.avatrade.com/",
    )).toBe(true);
    expect(shouldAttemptSamePageSignupClick(
      { text: "Register", href: "https://my.avatrade.com/register" },
      "https://my.avatrade.com/register",
      "https://www.avatrade.com/",
    )).toBe(false);
  });

  it("builds an assisted signup handoff plan for priority broker profiles", () => {
    const profile = getBrokerScriptProfile("plus500");
    const plan = buildSignupHandoffPlan({
      profile,
      runId: "run-plus500-1",
      signupUrl: "https://app.plus500.com/register",
      startedAt: "2026-05-17T10:00:00.000Z",
    });

    expect(plan?.step).toMatchObject({
      id: "run-plus500-1-step-3",
      stage: "signup",
      status: "paused",
      url: "https://app.plus500.com/register",
    });
    expect(plan?.taskReason).toBe("manual-review");
    expect(plan?.instructions).toContain("same browser session");
  });

  it("includes broker-specific deep-flow observation guidance in signup handoff instructions", () => {
    const profile = getBrokerScriptProfile("plus500");
    const plan = buildSignupHandoffPlan({
      profile,
      runId: "run-plus500-guidance",
      signupUrl: "https://app.plus500.com/register",
      startedAt: "2026-05-17T10:00:00.000Z",
    });

    expect(plan?.instructions).toContain("Profile: personal details, phone, residential address, tax residency");
    expect(plan?.instructions).toContain("Suit: CFD experience, financial knowledge, source of funds, risk acknowledgement");
    expect(plan?.instructions).toContain("KYC: passport, national id, driver license, selfie or liveness check");
    expect(plan?.instructions).toContain("Deposit: payment method availability, minimum deposit, verification-before-deposit state");
    expect(plan?.instructions).toContain("Do not enter or store field values.");
  });

  it("marks assisted signup handoff plans that must continue from a same-page button", () => {
    const profile = getBrokerScriptProfile("plus500");
    const plan = buildSignupHandoffPlan({
      profile,
      runId: "run-plus500-button",
      signupUrl: "https://www.plus500.com/",
      startedAt: "2026-05-17T10:00:00.000Z",
      samePageHandoff: true,
    });

    expect(plan?.step.detectedLabels).toContain("signup-entry:same-page-handoff");
    expect(plan?.step.notes).toContain("same page");
  });

  it("classifies signup preflight pages without submitting forms", () => {
    expect(
      classifySignupPreflight({
        title: "Create account",
        bodyText: "Enter your email address and password to continue.",
        currentUrl: "https://app.plus500.com/register",
      }),
    ).toMatchObject({
      status: "reached",
      humanTaskReason: "manual-review",
      labels: expect.arrayContaining(["signup-preflight", "signup-preflight:reached"]),
    });
  });

  it("extracts business schema labels from reached signup pages without submitting forms", () => {
    const preflight = classifySignupPreflight({
      title: "Create profile",
      bodyText: [
        "Create an individual or professional account.",
        "Enter your email address, password, country of residence, phone number optional.",
        "Suitability questions include trading experience and risk tolerance.",
        "You will later upload a passport, national ID, and proof of address.",
        "Deposit is available after KYC verification. Not available in United States.",
      ].join(" "),
      currentUrl: "https://app.plus500.com/register",
      fieldHints: ["Email address", "Password", "Country of residence", "Phone number optional"],
    });

    expect(preflight.labels).toEqual(expect.arrayContaining([
      "required-field:email",
      "required-field:password",
      "required-field:country of residence",
      "optional-field:phone number",
      "account-type:individual",
      "account-type:professional",
      "suitability-question:trading experience",
      "suitability-question:risk tolerance",
      "document-requested:passport",
      "document-requested:national id",
      "document-requested:proof of address",
      "deposit-gate:after-kyc",
      "country-restriction:United States",
    ]));
  });

  it("does not treat signup pages with passport metadata as blocked KYC checkpoints", () => {
    const preflight = classifySignupPreflight({
      title: "Forex Broker and CFD Provider",
      bodyText: [
        "Register an individual or corporate account.",
        "Enter first name, last name, email, country, and gender.",
        "Accepted identity document examples include passport.",
      ].join(" "),
      currentUrl: "https://portal.fpmarkets.com/sc-EN/register",
      fieldHints: ["Account Types", "Individual", "Corporate", "First Name", "Last Name", "Email", "Country", "Gender"],
    });

    expect(preflight).toMatchObject({
      status: "reached",
      humanTaskReason: "manual-review",
      blockedReason: undefined,
      labels: expect.arrayContaining([
        "signup-preflight:reached",
        "account-type:individual",
        "account-type:corporate",
        "document-requested:passport",
      ]),
    });
    expect(preflight.labels).not.toContain("defensive:kyc");
  });

  it("can ignore marketing body labels for same-page signup handoff preflight", () => {
    const preflight = classifySignupPreflight({
      title: "Regulated broker | Forex & CFD trading | AvaTrade",
      bodyText: "Open a corporate or demo account. Improve your trading experience with our education articles.",
      currentUrl: "https://www.avatrade.com/",
      fieldHints: [],
      businessLabelScope: "field-hints-only",
      preflightLabels: ["signup-preflight:same-page-click-attempted"],
    });

    expect(preflight).toMatchObject({
      status: "reached",
      humanTaskReason: "manual-review",
    });
    expect(preflight.labels).toEqual(expect.arrayContaining([
      "signup-preflight",
      "signup-preflight:reached",
      "signup-preflight:same-page-click-attempted",
      "title:Regulated broker | Forex & CFD trading | AvaTrade",
    ]));
    expect(preflight.labels).not.toEqual(expect.arrayContaining([
      "account-type:corporate",
      "account-type:demo",
      "suitability-question:trading experience",
    ]));
  });

  it("creates a profile observation step when signup preflight exposes real profile fields", () => {
    const preflight = classifySignupPreflight({
      title: "Forex Broker and CFD Provider",
      bodyText: [
        "Register an individual or corporate account.",
        "Enter first name, last name, email, country, and gender.",
      ].join(" "),
      currentUrl: "https://portal.fpmarkets.com/sc-EN/register",
      fieldHints: ["Account Types", "Individual", "Corporate", "First Name", "Last Name", "Email", "Country", "Gender"],
    });

    const step = createSignupProfileObservationStep({
      preflight,
      profile: getBrokerScriptProfile("fp-markets"),
      runId: "run-fp-markets-1",
      startedAt: "2026-05-17T10:00:00.000Z",
      sequence: 4,
    });

    expect(step).toMatchObject({
      id: "run-fp-markets-1-step-4",
      runId: "run-fp-markets-1",
      stage: "profile",
      url: "https://portal.fpmarkets.com/sc-EN/register",
      status: "passed",
      sensitive: false,
      detectedLabels: expect.arrayContaining([
        "deep-flow-stage:profile",
        "broker-stage:fp-markets:profile",
        "profile-form-observed:signup-preflight",
        "required-field:first name",
        "required-field:last name",
        "required-field:country",
        "required-field:gender",
        "account-type:individual",
      ]),
    });
  });

  it("does not create a profile observation for login-only signup preflight fields", () => {
    const preflight = classifySignupPreflight({
      title: "Plus500 WebTrader",
      bodyText: "Create account with email and password.",
      currentUrl: "https://app.plus500.com/trade",
      fieldHints: ["Email", "Password"],
    });

    expect(createSignupProfileObservationStep({
      preflight,
      profile: getBrokerScriptProfile("plus500"),
      runId: "run-plus500-1",
      startedAt: "2026-05-17T10:00:00.000Z",
      sequence: 4,
    })).toBeUndefined();
  });

  it("creates a suitability observation step when signup preflight exposes real questionnaire fields", () => {
    const preflight = classifySignupPreflight({
      title: "Appropriateness questionnaire",
      bodyText: "Tell us about your trading experience, source of funds, annual income, and net worth.",
      currentUrl: "https://my.avatrade.com/account/appropriateness",
      fieldHints: ["Trading experience", "Source of funds", "Annual income", "Net worth"],
    });

    const step = createSignupSuitabilityObservationStep({
      preflight,
      profile: getBrokerScriptProfile("avatrade"),
      runId: "run-avatrade-1",
      startedAt: "2026-05-17T10:00:00.000Z",
      sequence: 5,
    });

    expect(step).toMatchObject({
      id: "run-avatrade-1-step-5",
      runId: "run-avatrade-1",
      stage: "suitability",
      url: "https://my.avatrade.com/account/appropriateness",
      status: "passed",
      sensitive: false,
      detectedLabels: expect.arrayContaining([
        "deep-flow-stage:suitability",
        "broker-stage:avatrade:suitability",
        "deep-flow-hint:avatrade-suitability",
        "suitability-form-observed:signup-preflight",
        "suitability-question:trading experience",
        "suitability-question:source of funds",
        "suitability-question:income",
        "suitability-question:net worth",
      ]),
    });
  });

  it("orders structured signup preflight observation steps for per-stage artifacts", () => {
    const preflight = classifySignupPreflight({
      title: "Appropriateness questionnaire",
      bodyText: [
        "Enter first name, last name, and country of residence.",
        "Tell us about your trading experience, source of funds, annual income, and net worth.",
      ].join(" "),
      currentUrl: "https://my.avatrade.com/account/appropriateness",
      fieldHints: ["First name", "Last name", "Country of residence", "Trading experience", "Source of funds", "Annual income", "Net worth"],
    });

    const steps = createSignupPreflightObservationSteps({
      preflight,
      profile: getBrokerScriptProfile("avatrade"),
      runId: "run-avatrade-structured",
      startedAt: "2026-05-17T10:00:00.000Z",
      startingSequence: 4,
    });

    expect(steps.map((step) => [step.id, step.stage, signupObservationArtifactFileBaseName(step)])).toEqual([
      ["run-avatrade-structured-step-4", "profile", "profile-preflight"],
      ["run-avatrade-structured-step-5", "suitability", "suitability-preflight"],
    ]);
  });

  it("does not create a suitability observation from generic signup marketing copy", () => {
    const preflight = classifySignupPreflight({
      title: "Create profile",
      bodyText: "Create your account. Suitability questions include trading experience and risk tolerance.",
      currentUrl: "https://app.plus500.com/register",
    });

    expect(createSignupSuitabilityObservationStep({
      preflight,
      profile: getBrokerScriptProfile("plus500"),
      runId: "run-plus500-1",
      startedAt: "2026-05-17T10:00:00.000Z",
      sequence: 5,
    })).toBeUndefined();
  });

  it("creates a sensitive KYC observation step from a real identity checkpoint", () => {
    const preflight = classifySignupPreflight({
      title: "Verify your identity",
      bodyText: "Upload a passport or national ID to verify your identity before continuing.",
      currentUrl: "https://portal.fpmarkets.com/verification/identity",
    });

    const step = createSignupCheckpointObservationStep({
      preflight,
      profile: getBrokerScriptProfile("fp-markets"),
      stage: "kyc",
      runId: "run-fp-markets-kyc",
      startedAt: "2026-05-17T10:00:00.000Z",
      sequence: 6,
    });

    expect(step).toMatchObject({
      id: "run-fp-markets-kyc-step-6",
      stage: "kyc",
      status: "paused",
      sensitive: true,
      detectedLabels: expect.arrayContaining([
        "deep-flow-stage:kyc",
        "broker-stage:fp-markets:kyc",
        "deep-flow-hint:fp-markets-kyc",
        "kyc-checkpoint-observed:signup-preflight",
        "document-requested:passport",
        "document-requested:national id",
      ]),
    });
  });

  it("creates a sensitive POA observation step from a real address checkpoint", () => {
    const preflight = classifySignupPreflight({
      title: "Address verification",
      bodyText: "Upload a utility bill or bank statement as proof of address.",
      currentUrl: "https://hub.fusionmarkets.com/verification/address",
    });

    const step = createSignupCheckpointObservationStep({
      preflight,
      profile: getBrokerScriptProfile("fusion-markets"),
      stage: "poa",
      runId: "run-fusion-poa",
      startedAt: "2026-05-17T10:00:00.000Z",
      sequence: 6,
    });

    expect(step).toMatchObject({
      id: "run-fusion-poa-step-6",
      stage: "poa",
      status: "paused",
      sensitive: true,
      detectedLabels: expect.arrayContaining([
        "deep-flow-stage:poa",
        "broker-stage:fusion-markets:poa",
        "deep-flow-hint:fusion-markets-poa",
        "poa-checkpoint-observed:signup-preflight",
        "document-requested:proof of address",
        "document-requested:utility bill",
        "document-requested:bank statement",
      ]),
    });
  });

  it("creates a deposit-gate observation step from explicit deposit lock state", () => {
    const preflight = classifySignupPreflight({
      title: "Deposit",
      bodyText: "Deposit is locked until proof of address verification is complete.",
      currentUrl: "https://portal.fpmarkets.com/funding/deposit",
    });

    const step = createSignupCheckpointObservationStep({
      preflight,
      profile: getBrokerScriptProfile("fp-markets"),
      stage: "deposit-gate",
      runId: "run-fp-markets-deposit",
      startedAt: "2026-05-17T10:00:00.000Z",
      sequence: 6,
    });

    expect(step).toMatchObject({
      id: "run-fp-markets-deposit-step-6",
      stage: "deposit-gate",
      status: "passed",
      sensitive: false,
      detectedLabels: expect.arrayContaining([
        "deep-flow-stage:deposit-gate",
        "broker-stage:fp-markets:deposit-gate",
        "deep-flow-hint:fp-markets-deposit-gate",
        "deposit-gate-observed:signup-preflight",
        "deposit-gate:after-poa",
      ]),
    });
  });

  it("does not create a KYC checkpoint from signup identity document examples", () => {
    const preflight = classifySignupPreflight({
      title: "Forex Broker and CFD Provider",
      bodyText: "Register an individual account. Accepted identity document examples include passport.",
      currentUrl: "https://portal.fpmarkets.com/sc-EN/register",
    });

    expect(createSignupCheckpointObservationStep({
      preflight,
      profile: getBrokerScriptProfile("fp-markets"),
      stage: "kyc",
      runId: "run-fp-markets-register",
      startedAt: "2026-05-17T10:00:00.000Z",
      sequence: 6,
    })).toBeUndefined();
  });

  it("classifies defensive signup preflight pages as human checkpoints", () => {
    expect(
      classifySignupPreflight({
        title: "Security check",
        bodyText: "Drag the slider to verify before continuing.",
        currentUrl: "https://app.plus500.com/register",
      }),
    ).toMatchObject({
      status: "blocked",
      blockedReason: "slider",
      humanTaskReason: "slider",
      labels: expect.arrayContaining(["signup-preflight:blocked", "defensive:slider"]),
    });
  });

  it("classifies upload identity pages as KYC checkpoints", () => {
    expect(
      classifySignupPreflight({
        title: "Verify your identity",
        bodyText: "Upload a passport or national ID to verify your identity before continuing.",
        currentUrl: "https://portal.fpmarkets.com/verification/identity",
      }),
    ).toMatchObject({
      status: "blocked",
      blockedReason: "kyc",
      humanTaskReason: "kyc",
      labels: expect.arrayContaining(["signup-preflight:blocked", "defensive:kyc"]),
    });
  });

  it("classifies signup preflight navigation failures as manual review", () => {
    expect(
      classifySignupPreflight({
        title: "",
        bodyText: "",
        currentUrl: "https://app.plus500.com/register",
        navigationError: "net::ERR_CONNECTION_RESET",
      }),
    ).toMatchObject({
      status: "navigation-failed",
      humanTaskReason: "manual-review",
      labels: expect.arrayContaining(["signup-preflight:navigation-failed"]),
    });
  });

  it("summarizes broker-specific live probe observations with maintenance guidance", () => {
    const profile = getBrokerScriptProfile("plus500");
    const observation = createLiveProbeObservation({
      profile,
      title: "Plus500 CFD Trading",
      currentUrl: "https://www.plus500.com/",
      allCandidates: [
        { text: "Learn more", href: "https://www.plus500.com/learn" },
        { text: "Start Trading", href: "https://www.plus500.com/en/trading" },
      ],
    });

    expect(observation).toMatchObject({
      profileId: "plus500-cfd-onboarding-v1",
      confidence: "high",
      maintenanceStatus: "profile-ok",
      selectedSignupUrl: "https://www.plus500.com/en/trading",
      selectedMatchBy: "profile",
    });
    expect(observation.recommendations).toContain("Broker-specific signup profile is healthy.");
    expect(observation.topCandidates[0]).toMatchObject({
      text: "Start Trading",
      matchedHint: "plus500-start-trading",
    });
  });

  it("flags generic fallback live probe observations for profile maintenance", () => {
    const profile = getBrokerScriptProfile("plus500");
    const observation = createLiveProbeObservation({
      profile,
      title: "Plus500 CFD Trading",
      currentUrl: "https://www.plus500.com/",
      allCandidates: [
        { text: "Join now", href: "https://broker.example/join" },
      ],
    });

    expect(observation).toMatchObject({
      confidence: "medium",
      maintenanceStatus: "generic-fallback",
      selectedMatchBy: "generic",
    });
    expect(observation.recommendations.join(" ")).toContain("broker-specific onboarding hint");
  });

  it("summarizes button-only signup candidates as same-page assisted handoff", () => {
    const profile = getBrokerScriptProfile("plus500");
    const observation = createLiveProbeObservation({
      profile,
      title: "Plus500 CFD Trading",
      currentUrl: "https://www.plus500.com/",
      allCandidates: [
        { text: "Start Trading", href: "javascript:void(0)" },
      ],
    });

    expect(observation).toMatchObject({
      confidence: "high",
      maintenanceStatus: "profile-ok",
      selectedSignupUrl: "https://www.plus500.com/",
      selectedMatchBy: "profile",
    });
    expect(observation.recommendations.join(" ")).toContain("same page");
  });

  it.each([
    ["Drag the slider to verify", "slider"],
    ["We sent a verification link to your email", "email"],
    ["Enter the six-digit MFA code from your authenticator app", "mfa"],
    ["Complete the face liveness check to continue", "liveness"],
    ["Upload your passport or national ID", "kyc"],
    ["Upload a recent utility bill as proof of address", "poa"],
  ] as const)("classifies human-assisted checkpoint text: %s", (text, reason) => {
    expect(detectDefensiveCheckpoint(text)).toBe(reason);
  });
});
