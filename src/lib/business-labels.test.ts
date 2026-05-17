import { describe, expect, it } from "vitest";
import { businessLabelsFromPageText, businessSnapshotFromLabels } from "@/lib/business-labels";

describe("business label snapshots", () => {
  it("maps live probe business labels into structured snapshot fields", () => {
    expect(
      businessSnapshotFromLabels(
        [
          "required-field:email",
          "required-field:password",
          "optional-field:phone number",
          "account-type:individual",
          "suitability-question:trading experience",
          "document-requested:passport",
          "country-restriction:United States",
          "deposit-gate:after-kyc",
        ],
        { requiredFields: ["fallback"], manualBlockerReason: "Operator continuation required." },
      ),
    ).toEqual({
      requiredFields: ["email", "password"],
      optionalFields: ["phone number"],
      accountTypeOptions: ["individual"],
      suitabilityQuestions: ["trading experience"],
      documentsRequested: ["passport"],
      countryRestrictions: ["United States"],
      depositGateState: "after-kyc",
      manualBlockerReason: "Operator continuation required.",
    });
  });

  it("extracts labels from non-sensitive observed page text and field hints", () => {
    expect(
      businessLabelsFromPageText({
        bodyText: [
          "Choose an individual or professional account.",
          "Suitability covers trading experience and employment status.",
          "Upload a passport and proof of address.",
          "Deposit is available after KYC verification. US residents are not accepted.",
        ].join(" "),
        fieldHints: ["First name", "Last name", "Date of birth", "Phone number optional"],
      }),
    ).toEqual(expect.arrayContaining([
      "required-field:first name",
      "required-field:last name",
      "required-field:date of birth",
      "optional-field:phone number",
      "account-type:individual",
      "account-type:professional",
      "suitability-question:trading experience",
      "suitability-question:employment status",
      "document-requested:passport",
      "document-requested:proof of address",
      "deposit-gate:after-kyc",
      "country-restriction:United States",
    ]));
  });

  it("ignores technical consent and anti-bot controls from real signup pages", () => {
    const labels = businessLabelsFromPageText({
      bodyText: "Plus500 WebTrader login and registration page.",
      fieldHints: [
        "Email",
        "Password",
        "g-recaptcha-response",
        "Cookie list search",
        "Performance and functionality cookies",
        "Targeting cookies",
        "LanguageSelection",
        "Keep me logged in",
        "checkbox label",
      ],
    });

    expect(labels).toEqual(expect.arrayContaining([
      "required-field:email",
      "required-field:password",
    ]));
    expect(labels).not.toEqual(expect.arrayContaining([
      "required-field:g-recaptcha-response",
      "required-field:cookie list search",
      "required-field:performance and functionality cookies",
      "required-field:targeting cookies",
      "required-field:languageselection",
      "required-field:keep me logged in",
      "required-field:checkbox label",
    ]));
  });

  it("normalizes real Fusion signup fields and drops consent or password visibility controls", () => {
    const labels = businessLabelsFromPageText({
      bodyText: "Sign Up for Fusion Markets",
      fieldHints: [
        "E-mail",
        "Password",
        "I confirm I am over 18 years and accept the Terms and Conditions",
        "Toggle confidential visibility",
      ],
    });

    expect(labels).toEqual(expect.arrayContaining([
      "required-field:email",
      "required-field:password",
    ]));
    expect(labels).not.toEqual(expect.arrayContaining([
      "required-field:e-mail",
      "required-field:i confirm i am over 18 years and accept the terms and conditions",
      "required-field:toggle confidential visibility",
    ]));
  });

  it("does not convert country or gender option values into required fields", () => {
    const labels = businessLabelsFromPageText({
      bodyText: "Register an FP Markets account.",
      fieldHints: [
        "Account Types",
        "Individual",
        "Corporate",
        "Country",
        "Australia",
        "Argentina",
        "Aland Islands",
        "Gender",
        "Male",
        "Female",
        "Other",
        "Send OTP (60)",
        "First Name",
        "Last Name",
        "Email",
      ],
    });

    expect(labels).toEqual(expect.arrayContaining([
      "account-type:individual",
      "account-type:corporate",
      "required-field:country",
      "required-field:gender",
      "required-field:first name",
      "required-field:last name",
      "required-field:email",
    ]));
    expect(labels).not.toEqual(expect.arrayContaining([
      "required-field:australia",
      "required-field:argentina",
      "required-field:aland islands",
      "required-field:male",
      "required-field:female",
      "required-field:male female other",
      "required-field:other",
      "required-field:send otp (60)",
    ]));
  });

  it("does not treat platform instrument search controls as signup required fields", () => {
    const labels = businessLabelsFromPageText({
      bodyText: "Register with AvaTrade.",
      fieldHints: [
        "Email",
        "Password",
        "Search for an instrument",
      ],
    });

    expect(labels).toEqual(expect.arrayContaining([
      "required-field:email",
      "required-field:password",
    ]));
    expect(labels).not.toEqual(expect.arrayContaining([
      "required-field:search for an instrument",
    ]));
  });

  it("derives business questions and documents from form field hints when page text is sparse", () => {
    const labels = businessLabelsFromPageText({
      bodyText: "Complete your profile to continue.",
      fieldHints: [
        "Residential address",
        "Tax residency",
        "Employment status",
        "Annual income",
        "Net worth",
        "Source of funds",
        "Account type Retail",
        "Proof of identity document",
        "Proof of address document",
      ],
    });

    expect(labels).toEqual(expect.arrayContaining([
      "required-field:residential address",
      "required-field:tax residency",
      "suitability-question:employment status",
      "suitability-question:income",
      "suitability-question:net worth",
      "suitability-question:source of funds",
      "account-type:retail",
      "document-requested:government identity document",
      "document-requested:proof of address",
    ]));
  });

  it("ignores non-business labels and invalid deposit gate values", () => {
    expect(
      businessSnapshotFromLabels(
        [
          "signup-preflight:reached",
          "title:Create profile",
          "deposit-gate:after-bank-transfer",
        ],
        { optionalFields: ["referral code"] },
      ),
    ).toEqual({
      optionalFields: ["referral code"],
    });
  });
});
