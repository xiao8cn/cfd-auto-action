import { describe, expect, it } from "vitest";
import { summarizeBusinessProfile } from "@/lib/business-profile";
import type { StepBusinessSnapshot } from "@/lib/types";

describe("business profile summary", () => {
  it("summarizes latest signup, KYC, POA, suitability, and deposit-gate requirements", () => {
    const summaries = summarizeBusinessProfile([
      snapshot("signup", "signup", "2026-05-16T02:00:00.000Z", {
        requiredFields: ["email", "password", "country of residence"],
        optionalFields: ["phone number"],
      }),
      snapshot("kyc-old", "kyc", "2026-05-16T01:00:00.000Z", {
        documentsRequested: ["passport"],
      }),
      snapshot("kyc-new", "kyc", "2026-05-16T02:00:00.000Z", {
        requiredFields: ["identity document type"],
        documentsRequested: ["government identity document"],
      }),
      snapshot("poa", "poa", "2026-05-16T02:00:00.000Z", {
        documentsRequested: ["proof of address"],
      }),
      snapshot("suitability", "suitability", "2026-05-16T02:00:00.000Z", {
        suitabilityQuestions: ["risk tolerance", "trading experience"],
      }),
      snapshot("deposit", "deposit-gate", "2026-05-16T02:00:00.000Z", {
        depositGateState: "after-poa",
      }),
    ]);

    expect(summaries).toEqual([
      expect.objectContaining({
        stage: "signup",
        requiredFields: ["email", "password", "country of residence"],
        optionalFields: ["phone number"],
      }),
      expect.objectContaining({
        stage: "suitability",
        suitabilityQuestions: ["risk tolerance", "trading experience"],
      }),
      expect.objectContaining({
        stage: "kyc",
        requiredFields: ["identity document type"],
        documentsRequested: ["government identity document"],
      }),
      expect.objectContaining({
        stage: "poa",
        documentsRequested: ["proof of address"],
      }),
      expect.objectContaining({
        stage: "deposit-gate",
        depositGateState: "after-poa",
      }),
    ]);
  });
});

function snapshot(
  id: string,
  stage: StepBusinessSnapshot["stage"],
  createdAt: string,
  snapshotJson: StepBusinessSnapshot["snapshotJson"],
): StepBusinessSnapshot {
  return {
    id,
    runId: "run-1",
    stepId: `step-${id}`,
    stage,
    snapshotJson,
    sensitivity: stage === "kyc" || stage === "poa" ? "sensitive-skipped" : "non-sensitive",
    comparableHash: id,
    createdAt,
  };
}
