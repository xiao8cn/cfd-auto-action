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
