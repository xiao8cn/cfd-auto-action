import { describe, expect, it } from "vitest";
import { extractVerificationEvidence } from "@/lib/test-inbox";

describe("test inbox parser", () => {
  it("extracts verification link and code from authorized test email", () => {
    const evidence = extractVerificationEvidence({
      subject: "Verify your Plus500 account",
      text: "Your verification code is 123456. Click https://example.test/verify?token=abc to continue.",
      html: "",
    });

    expect(evidence).toEqual({
      code: "123456",
      links: ["https://example.test/verify?token=abc"],
    });
  });

  it("extracts links from simple html email bodies", () => {
    const evidence = extractVerificationEvidence({
      subject: "Confirm your address",
      text: "",
      html: '<a href="https://broker.test/email/confirm?token=xyz">Confirm email</a>',
    });

    expect(evidence).toEqual({
      links: ["https://broker.test/email/confirm?token=xyz"],
    });
  });

  it("returns empty evidence when no verification content exists", () => {
    expect(extractVerificationEvidence({ subject: "Welcome", text: "No code here.", html: "" })).toEqual({
      links: [],
    });
  });
});
