import type { AutomationSettings } from "@/lib/types";

export type OperationalHealthStatus = "ok" | "warn" | "fail";

export type OperationalHealthCheck = {
  status: OperationalHealthStatus;
  message: string;
};

export type OperationalHealth = {
  status: OperationalHealthStatus;
  checkedAt: string;
  checks: {
    database: OperationalHealthCheck;
    artifactRoot: OperationalHealthCheck;
    targets: OperationalHealthCheck;
    settings: OperationalHealthCheck;
  };
};

export function buildOperationalHealth({
  databaseOk,
  artifactRootWritable,
  targetCount,
  enabledTargetCount,
  settings,
  checkedAt = new Date().toISOString(),
}: {
  databaseOk: boolean;
  artifactRootWritable: boolean;
  targetCount: number;
  enabledTargetCount: number;
  settings: AutomationSettings;
  checkedAt?: string;
}): OperationalHealth {
  const checks: OperationalHealth["checks"] = {
    database: databaseOk
      ? { status: "ok", message: "PostgreSQL is reachable." }
      : { status: "fail", message: "PostgreSQL is not reachable." },
    artifactRoot: artifactRootWritable
      ? { status: "ok", message: "Artifact root is writable." }
      : { status: "fail", message: "Artifact root is not writable." },
    targets: targetCheck(targetCount, enabledTargetCount),
    settings: settingsCheck(settings, enabledTargetCount),
  };

  const statuses = Object.values(checks).map((check) => check.status);
  const status = statuses.includes("fail")
    ? "fail"
    : statuses.includes("warn")
      ? "warn"
      : "ok";

  return {
    status,
    checkedAt,
    checks,
  };
}

function targetCheck(targetCount: number, enabledTargetCount: number): OperationalHealthCheck {
  if (targetCount === 0) {
    return {
      status: "fail",
      message: "No broker targets are available.",
    };
  }
  if (enabledTargetCount === 0) {
    return {
      status: "warn",
      message: "Broker targets exist, but none are enabled.",
    };
  }
  return {
    status: "ok",
    message: `${enabledTargetCount}/${targetCount} broker targets are enabled.`,
  };
}

function settingsCheck(settings: AutomationSettings, enabledTargetCount: number): OperationalHealthCheck {
  if (settings.scheduleEnabled && enabledTargetCount === 0) {
    return {
      status: "warn",
      message: "Scheduled runs are enabled but no broker targets are enabled.",
    };
  }
  return {
    status: "ok",
    message: `Default run mode is ${settings.defaultRunMode}; sensitive artifact policy is ${settings.sensitiveArtifactPolicy}.`,
  };
}
