import { describe, expect, it } from "vitest";
import { DEFAULT_AUTOMATION_SETTINGS } from "@/lib/automation-settings";
import { createScheduledBatchDecision, createScheduledBatchInput } from "@/lib/scheduled-runs";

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

  it("skips scheduled creation when the current due slot already has a batch", () => {
    const decision = createScheduledBatchDecision({
      settings: {
        ...DEFAULT_AUTOMATION_SETTINGS,
        scheduleEnabled: true,
        scheduleCron: "0 8 * * 1",
      },
      brokerIds: ["plus500"],
      lastScheduledBatchAt: "2026-05-18T08:05:00.000Z",
      now: new Date("2026-05-18T09:00:00.000Z"),
    });

    expect(decision).toMatchObject({
      action: "skip",
      status: "skipped-not-due",
      dueAt: "2026-05-18T08:00:00.000Z",
      nextDueAt: "2026-05-25T08:00:00.000Z",
    });
  });

  it("creates a scheduled batch when a new due slot has not been batched", () => {
    const decision = createScheduledBatchDecision({
      settings: {
        ...DEFAULT_AUTOMATION_SETTINGS,
        scheduleEnabled: true,
        scheduleCron: "30 6 * * *",
      },
      brokerIds: ["plus500"],
      lastScheduledBatchAt: "2026-05-16T06:35:00.000Z",
      now: new Date("2026-05-17T07:00:00.000Z"),
    });

    expect(decision).toMatchObject({
      action: "create",
      dueAt: "2026-05-17T06:30:00.000Z",
      nextDueAt: "2026-05-18T06:30:00.000Z",
    });
  });

  it("allows operator-forced scheduled batch creation for manual verification", () => {
    const decision = createScheduledBatchDecision({
      settings: {
        ...DEFAULT_AUTOMATION_SETTINGS,
        scheduleEnabled: true,
        scheduleCron: "0 8 * * 1",
      },
      brokerIds: ["plus500"],
      lastScheduledBatchAt: "2026-05-18T08:05:00.000Z",
      now: new Date("2026-05-18T09:00:00.000Z"),
      force: true,
      createdBy: "local-operator",
    });

    expect(decision).toMatchObject({
      action: "create",
      dueAt: "2026-05-18T09:00:00.000Z",
      input: {
        createdBy: "local-operator",
        triggerType: "scheduled",
      },
    });
  });
});
