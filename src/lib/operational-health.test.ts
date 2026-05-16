import { describe, expect, it } from "vitest";
import { buildOperationalHealth } from "@/lib/operational-health";
import { DEFAULT_AUTOMATION_SETTINGS } from "@/lib/automation-settings";

describe("operational health summary", () => {
  it("is ok when database, artifacts, settings, and enabled targets are available", () => {
    expect(buildOperationalHealth({
      databaseOk: true,
      artifactRootWritable: true,
      targetCount: 11,
      enabledTargetCount: 10,
      settings: DEFAULT_AUTOMATION_SETTINGS,
    })).toMatchObject({
      status: "ok",
      checks: {
        database: { status: "ok" },
        artifactRoot: { status: "ok" },
        targets: { status: "ok" },
        settings: { status: "ok" },
      },
    });
  });

  it("fails when database or artifact root is unavailable", () => {
    expect(buildOperationalHealth({
      databaseOk: false,
      artifactRootWritable: true,
      targetCount: 1,
      enabledTargetCount: 1,
      settings: DEFAULT_AUTOMATION_SETTINGS,
    }).status).toBe("fail");

    expect(buildOperationalHealth({
      databaseOk: true,
      artifactRootWritable: false,
      targetCount: 1,
      enabledTargetCount: 1,
      settings: DEFAULT_AUTOMATION_SETTINGS,
    }).status).toBe("fail");
  });

  it("warns when scheduled runs are enabled without enabled targets", () => {
    expect(buildOperationalHealth({
      databaseOk: true,
      artifactRootWritable: true,
      targetCount: 11,
      enabledTargetCount: 0,
      settings: {
        ...DEFAULT_AUTOMATION_SETTINGS,
        scheduleEnabled: true,
      },
    })).toMatchObject({
      status: "warn",
      checks: {
        targets: { status: "warn" },
        settings: { status: "warn" },
      },
    });
  });
});
