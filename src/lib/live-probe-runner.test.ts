import { describe, expect, it } from "vitest";
import { getBrokerScriptProfile } from "@/lib/broker-script-profiles";
import { detectDefensiveCheckpoint, selectSignupCandidate } from "@/lib/live-probe-runner";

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
