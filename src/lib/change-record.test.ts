import { describe, expect, it } from "vitest";
import { applyChangeRecordDecision } from "@/lib/change-record";

describe("change record decisions", () => {
  it("accepts needs-follow-up decisions with trimmed notes", () => {
    expect(applyChangeRecordDecision({
      decision: "needs-follow-up",
      notes: "  confirm regulator source  ",
    })).toEqual({
      analystDecision: "needs-follow-up",
      notes: "confirm regulator source",
    });
  });

  it("rejects unsupported decisions", () => {
    expect(() => applyChangeRecordDecision({
      decision: "defer" as never,
    })).toThrow("Unsupported change record decision");
  });
});
