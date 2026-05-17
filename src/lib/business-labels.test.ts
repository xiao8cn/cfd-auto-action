import { describe, expect, it } from "vitest";
import { businessSnapshotFromLabels } from "@/lib/business-labels";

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
