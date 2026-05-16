import { describe, expect, it } from "vitest";
import { DEFAULT_AUTOMATION_SETTINGS } from "@/lib/automation-settings";
import { createScheduledBatchInput } from "@/lib/scheduled-runs";

describe("scheduled run batch input", () => {
  it("does not create a batch input when scheduling is disabled", () => {
    expect(createScheduledBatchInput({
      settings: {
        ...DEFAULT_AUTOMATION_SETTINGS,
        scheduleEnabled: false,
      },
      brokerIds: ["plus500"],
      now: new Date("2026-05-16T08:00:00.000Z"),
    })).toBeUndefined();
  });

  it("creates a scheduled batch input for enabled brokers", () => {
    expect(createScheduledBatchInput({
      settings: {
        ...DEFAULT_AUTOMATION_SETTINGS,
        scheduleEnabled: true,
        defaultRunMode: "live-probe",
      },
      brokerIds: ["plus500", "fusion-markets"],
      now: new Date("2026-05-16T08:00:00.000Z"),
    })).toEqual({
      name: "Scheduled CFD batch 2026-05-16T08:00:00.000Z",
      brokerIds: ["plus500", "fusion-markets"],
      mode: "live-probe",
      createdBy: "scheduler",
      triggerType: "scheduled",
    });
  });

  it("does not create a batch input when no enabled brokers exist", () => {
    expect(createScheduledBatchInput({
      settings: {
        ...DEFAULT_AUTOMATION_SETTINGS,
        scheduleEnabled: true,
      },
      brokerIds: [],
      now: new Date("2026-05-16T08:00:00.000Z"),
    })).toBeUndefined();
  });
});
