import { describe, expect, it } from "vitest";
import {
  getBrokerScriptProfile,
  selectSignupCandidateForProfile,
  shouldHandoffAtSignup,
} from "@/lib/broker-script-profiles";

describe("broker script profiles", () => {
  const cfdBrokerProfiles = [
    ["fusion-markets", "Fusion Markets CFD onboarding profile"],
    ["fp-markets", "FP Markets CFD onboarding profile"],
    ["blackbull-markets", "BlackBull Markets CFD onboarding profile"],
    ["pepperstone", "Pepperstone CFD onboarding profile"],
    ["global-prime", "Global Prime CFD onboarding profile"],
    ["xm", "XM CFD onboarding profile"],
    ["etoro", "eToro CFD onboarding profile"],
    ["avatrade", "AvaTrade CFD onboarding profile"],
    ["activtrades", "ActivTrades CFD onboarding profile"],
    ["axi", "Axi CFD onboarding profile"],
    ["plus500", "Plus500 CFD onboarding profile"],
  ] as const;

  it.each([
    ["plus500", "Plus500 CFD onboarding profile"],
    ["etoro", "eToro CFD onboarding profile"],
    ["avatrade", "AvaTrade CFD onboarding profile"],
  ])("provides a broker-specific profile for %s", (brokerId, expectedName) => {
    const profile = getBrokerScriptProfile(brokerId);

    expect(profile.name).toBe(expectedName);
    expect(profile.brokerId).toBe(brokerId);
    expect(profile.version).toMatch(/^v\d+/);
    expect(profile.onboardingEntryHints.length).toBeGreaterThan(0);
  });

  it.each(cfdBrokerProfiles)("covers the CFD target pool with profile %s", (brokerId, expectedName) => {
    const profile = getBrokerScriptProfile(brokerId);

    expect(profile.id).toBe(`${brokerId}-cfd-onboarding-v1`);
    expect(profile.name).toBe(expectedName);
    expect(profile.onboardingEntryHints[0].hrefIncludes.join(" ")).toContain(brokerId.split("-")[0]);
  });

  it("selects a profile-specific signup candidate before a generic account link", () => {
    const profile = getBrokerScriptProfile("plus500");

    const candidate = selectSignupCandidateForProfile(profile, [
      { text: "Open Account", href: "https://example.test/open-account" },
      { text: "Start Trading", href: "https://www.plus500.com/en/trading" },
    ]);

    expect(candidate).toEqual({
      text: "Start Trading",
      href: "https://www.plus500.com/en/trading",
      matchedBy: "profile",
      matchedHint: "plus500-start-trading",
    });
  });

  it("prefers Fusion Markets hub signup over product account information pages", () => {
    const candidate = selectSignupCandidateForProfile(getBrokerScriptProfile("fusion-markets"), [
      { text: "Products and Accounts", href: "https://fusionmarkets.com/Trading/Products-and-accounts" },
      { text: "Zero Account", href: "https://fusionmarkets.com/Trading/Zero-Trading-Account" },
      { text: "Create an account", href: "https://hub.fusionmarkets.com/auth/sign-up" },
      { text: "Start Trading", href: "https://hub.fusionmarkets.com/auth/sign-up" },
      { text: "GET A LIVE ACCOUNT", href: "https://hub.fusionmarkets.com/auth/sign-up" },
    ]);

    expect(candidate).toMatchObject({
      href: "https://hub.fusionmarkets.com/auth/sign-up",
      matchedBy: "profile",
      matchedHint: "fusion-markets-hub-signup",
    });
  });

  it("does not select broker education or partner links as AvaTrade signup entries", () => {
    const candidate = selectSignupCandidateForProfile(getBrokerScriptProfile("avatrade"), [
      {
        text: "Start Trading Now… Quick & Dirty",
        href: "https://academy.avatrade.com/courses/start-trading-now-quick-dirty?utm_source=avasite&utm_medium=upper_menu&utm_campaign=dropdown",
      },
      { text: "Become a Partner", href: "https://www.avapartner.com/register" },
      { text: "", href: "https://www.avatrade.com/" },
      { text: "Forex Trading", href: "https://www.avatrade.com/forex" },
      { text: "Vanilla Options", href: "https://www.avatrade.com/forex/what-are-vanilla-options" },
      { text: "What are CFDs", href: "https://www.avatrade.com/cfd-trading/what-are-cfds" },
    ]);

    expect(candidate).toBeUndefined();
  });

  it("still selects a real AvaTrade registration candidate when present", () => {
    const candidate = selectSignupCandidateForProfile(getBrokerScriptProfile("avatrade"), [
      { text: "Start Trading Now… Quick & Dirty", href: "https://academy.avatrade.com/courses/start-trading-now-quick-dirty" },
      { text: "Become a Partner", href: "https://www.avapartner.com/register" },
      { text: "Register", href: "https://my.avatrade.com/register" },
    ]);

    expect(candidate).toMatchObject({
      text: "Register",
      href: "https://my.avatrade.com/register",
      matchedBy: "profile",
      matchedHint: "avatrade-register",
    });
  });

  it("falls back to the generic onboarding profile for unknown brokers", () => {
    const profile = getBrokerScriptProfile("unknown-broker");

    expect(profile.id).toBe("generic-onboarding-v1");
    expect(selectSignupCandidateForProfile(profile, [{ text: "Register", href: "https://broker.test/register" }])).toMatchObject({
      href: "https://broker.test/register",
      matchedBy: "generic",
    });
  });

  it("models defensive verifications as human checkpoints only", () => {
    const profiles = cfdBrokerProfiles.map(([brokerId]) => getBrokerScriptProfile(brokerId));

    for (const profile of profiles) {
      expect(profile.defensiveCheckpoints).toEqual(
        expect.arrayContaining(["cloudflare", "captcha", "slider", "email", "mfa", "kyc", "poa"]),
      );
      expect(profile.disallowedActions).toEqual(
        expect.arrayContaining(["captcha-solving-service", "verification-bypass", "synthetic-identity-submission"]),
      );
      expect(profile.operatorGuidance.join(" ").toLowerCase()).not.toMatch(/bypass|solve captcha|disable cloudflare/);
    }
  });

  it.each(cfdBrokerProfiles.map(([brokerId]) => brokerId))("%s has a deep priority onboarding profile", (brokerId) => {
    const profile = getBrokerScriptProfile(brokerId);

    expect(profile.id).toContain(brokerId);
    expect(profile.signupCandidates.length).toBeGreaterThanOrEqual(2);
    expect(profile.defensiveCheckpoints).toContain("email");
    expect(profile.assistedStages).toEqual(expect.arrayContaining(["kyc", "poa", "deposit-gate"]));
    expect(profile.deepFlowHints.map((hint) => hint.stage)).toEqual(
      expect.arrayContaining(["profile", "suitability", "kyc", "poa", "deposit-gate"]),
    );
    expect(profile.deepFlowHints.filter((hint) => hint.brokerSpecific)).toHaveLength(5);
  });

  it.each([
    ["plus500", "plus500-kyc", "identity verification"],
    ["etoro", "etoro-kyc", "proof of identity"],
    ["avatrade", "avatrade-suitability", "appropriateness questionnaire"],
    ["fp-markets", "fp-markets-deposit-gate", "funding"],
    ["fusion-markets", "fusion-markets-poa", "hub address verification"],
    ["blackbull-markets", "blackbull-markets-suitability", "client portal questionnaire"],
    ["pepperstone", "pepperstone-kyc", "secure client area identity"],
    ["global-prime", "global-prime-poa", "client portal address verification"],
    ["xm", "xm-deposit-gate", "members area deposit"],
    ["activtrades", "activtrades-profile", "secure area profile"],
    ["axi", "axi-suitability", "client portal trading questionnaire"],
  ])("%s exposes maintainable broker-specific deep-flow hint ids", (brokerId, expectedHintId, expectedBrokerTerm) => {
    const profile = getBrokerScriptProfile(brokerId);
    const hint = profile.deepFlowHints.find((item) => item.id === expectedHintId);

    expect(hint).toBeDefined();
    expect(`${hint?.urlIncludes.join(" ")} ${hint?.textMatches.join(" ")} ${hint?.fieldMatches.join(" ")}`).toContain(expectedBrokerTerm);
  });

  it.each(cfdBrokerProfiles.map(([brokerId]) => brokerId))("%s starts real assisted flow handoff at signup", (brokerId) => {
    const profile = getBrokerScriptProfile(brokerId);

    expect(shouldHandoffAtSignup(profile)).toBe(true);
    expect(profile.operatorGuidance.join(" ").toLowerCase()).toContain("same browser session");
  });
});
