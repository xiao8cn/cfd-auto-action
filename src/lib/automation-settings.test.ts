import { describe, expect, it } from "vitest";
import {
  DEFAULT_AUTOMATION_SETTINGS,
  applyAutomationSettingsPatch,
} from "@/lib/automation-settings";

describe("automation settings", () => {
  it("keeps existing fields when applying a partial patch", () => {
    expect(applyAutomationSettingsPatch(DEFAULT_AUTOMATION_SETTINGS, {
      artifactRetentionDays: 45,
      updatedBy: "analyst-1",
    }, "2026-05-16T12:00:00.000Z")).toMatchObject({
      sourceUrl: DEFAULT_AUTOMATION_SETTINGS.sourceUrl,
      defaultRunMode: DEFAULT_AUTOMATION_SETTINGS.defaultRunMode,
      sensitiveArtifactPolicy: DEFAULT_AUTOMATION_SETTINGS.sensitiveArtifactPolicy,
      artifactRetentionDays: 45,
      updatedAt: "2026-05-16T12:00:00.000Z",
      updatedBy: "analyst-1",
    });
  });

  it("trims schedule cron updates", () => {
    expect(applyAutomationSettingsPatch(DEFAULT_AUTOMATION_SETTINGS, {
      scheduleCron: " 30 6 * * * ",
    }).scheduleCron).toBe("30 6 * * *");
  });

  it("clamps artifact retention to the local privacy policy range", () => {
    expect(applyAutomationSettingsPatch(DEFAULT_AUTOMATION_SETTINGS, {
      artifactRetentionDays: 0,
    }).artifactRetentionDays).toBe(1);

    expect(applyAutomationSettingsPatch(DEFAULT_AUTOMATION_SETTINGS, {
      artifactRetentionDays: 999,
    }).artifactRetentionDays).toBe(365);
  });

  it("rejects unknown sensitive artifact policies", () => {
    expect(() => applyAutomationSettingsPatch(DEFAULT_AUTOMATION_SETTINGS, {
      sensitiveArtifactPolicy: "persist-raw" as never,
    })).toThrow("Unsupported sensitive artifact policy");
  });
});
