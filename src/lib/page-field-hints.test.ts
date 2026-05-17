import { describe, expect, it } from "vitest";
import {
  pageFieldHintsFromControlMetadata,
  pageFieldHintsFromFrameControlMetadata,
} from "@/lib/page-field-hints";

describe("page field hint extraction", () => {
  it("captures labels placeholders select options and radio groups from broker onboarding forms", () => {
    const hints = pageFieldHintsFromControlMetadata([
      {
        tagName: "input",
        type: "text",
        id: "firstName",
        explicitLabel: "First name",
        placeholder: "Given name",
      },
      {
        tagName: "select",
        id: "accountType",
        explicitLabel: "Account type",
        optionTexts: ["Retail", "Professional", "Corporate"],
      },
      {
        tagName: "input",
        type: "radio",
        name: "experience",
        wrapperLabel: "Trading experience",
        groupLabel: "CFD experience",
      },
      {
        tagName: "button",
        text: "Upload proof of address",
        ariaLabel: "Upload proof of address",
      },
    ]);

    expect(hints).toEqual([
      "First name",
      "Given name",
      "Account type",
      "Retail",
      "Professional",
      "Corporate",
      "Trading experience",
      "CFD experience",
      "Upload proof of address",
    ]);
  });

  it("filters technical controls and deduplicates case-insensitively", () => {
    expect(pageFieldHintsFromControlMetadata([
      { tagName: "input", type: "hidden", name: "csrf" },
      { tagName: "input", type: "text", explicitLabel: "Email" },
      { tagName: "input", type: "email", placeholder: "email" },
      { tagName: "textarea", explicitLabel: "g-recaptcha-response" },
      { tagName: "button", type: "submit", text: "Continue" },
      { tagName: "button", text: "Risk acknowledgement" },
    ])).toEqual(["Email", "Risk acknowledgement"]);
  });

  it("merges signup field hints from accessible child frames", () => {
    const hints = pageFieldHintsFromFrameControlMetadata([
      [
        { tagName: "input", type: "email", explicitLabel: "Email" },
      ],
      [
        { tagName: "input", type: "text", explicitLabel: "First name" },
        { tagName: "input", type: "text", explicitLabel: "Last name" },
        { tagName: "select", explicitLabel: "Country of residence" },
      ],
    ]);

    expect(hints).toEqual([
      "Email",
      "First name",
      "Last name",
      "Country of residence",
    ]);
  });
});
