import { describe, expect, it } from "vitest";
import { createSnapshotForStep } from "@/lib/business-snapshot";
import type { FlowStep } from "@/lib/types";

function step(overrides: Partial<FlowStep>): FlowStep {
  return {
    id: "step-1",
    runId: "run-1",
    stage: "profile",
    url: "https://broker.test/profile",
    status: "passed",
    startedAt: "2026-05-16T00:00:00.000Z",
    detectedLabels: [],
    notes: "Profile fields detected.",
    sensitive: false,
    ...overrides,
  };
}

describe("business snapshots", () => {
  it("creates stable hashes for equivalent business content", () => {
    const first = createSnapshotForStep(step({}), {
      requiredFields: ["email", "country"],
      optionalFields: ["middleName"],
    });
    const second = createSnapshotForStep(step({}), {
      optionalFields: ["middleName"],
      requiredFields: ["email", "country"],
    });

    expect(first.comparableHash).toBe(second.comparableHash);
  });

  it("redacts sensitive KYC and POA step values while keeping requirement schema", () => {
    const snapshot = createSnapshotForStep(
      step({
        stage: "kyc",
        url: "https://broker.test/identity-verification",
        sensitive: true,
      }),
      {
        requiredFields: ["passportNumber"],
        documentsRequested: ["passport", "proof of address"],
        operatorNotes: "Uploaded passport number 123456 by hand.",
      },
    );

    expect(snapshot.sensitivity).toBe("sensitive-skipped");
    expect(snapshot.snapshotJson.requiredFields).toEqual(["passportNumber"]);
    expect(snapshot.snapshotJson.documentsRequested).toEqual(["passport", "proof of address"]);
    expect(snapshot.snapshotJson.operatorNotes).toBe("Sensitive operator notes redacted.");
  });
});
