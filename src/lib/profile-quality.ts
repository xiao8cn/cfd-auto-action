import type {
  AutomationRun,
  BrokerProfileQuality,
  BrokerTarget,
  FlowStep,
  HumanTask,
  ProfileQualitySummary,
  ProfileQualityStatus,
} from "@/lib/types";

export function createProfileQuality(input: {
  target: BrokerTarget;
  latestRun?: AutomationRun;
  latestRunSteps: FlowStep[];
  openHumanTasks: HumanTask[];
}): BrokerProfileQuality {
  const { target, latestRun, latestRunSteps, openHumanTasks } = input;
  if (!latestRun) {
    return {
      status: "not-run",
      scriptProfile: target.scriptProfile,
      needsMaintenance: false,
      summary: "No run has been recorded for this broker.",
    };
  }

  const labels = latestRunSteps.flatMap((step) => step.detectedLabels.map((label) => label.toLowerCase()));
  const matchedHint = extractLabelValue(labels, "signup-hint:");

  if (labels.includes("signup-match:profile")) {
    return buildQuality("profile-hit", target, latestRun, matchedHint, false, "Signup entry matched the broker-specific script profile.");
  }

  if (labels.includes("signup-match:generic")) {
    return buildQuality("generic-fallback", target, latestRun, matchedHint, true, "Signup entry matched only the generic fallback profile.");
  }

  if (labels.some((label) => label.startsWith("defensive:"))) {
    const defensiveReason = labels.find((label) => label.startsWith("defensive:"))?.replace("defensive:", "");
    return buildQuality("defensive-pause", target, latestRun, defensiveReason, false, "Probe paused at a defensive verification checkpoint.");
  }

  if (
    labels.includes("signup-entry-missing") ||
    openHumanTasks.some((task) => task.reason === "manual-review") ||
    latestRun.status === "paused"
  ) {
    return buildQuality("manual-review", target, latestRun, matchedHint, true, "Signup entry was not confidently detected and needs analyst review.");
  }

  return buildQuality("manual-review", target, latestRun, matchedHint, true, "Profile match quality could not be determined from the latest run labels.");
}

export function summarizeProfileQuality(items: Array<Pick<BrokerProfileQuality, "status" | "needsMaintenance">>): ProfileQualitySummary {
  return {
    total: items.length,
    profileHit: countStatus(items, "profile-hit"),
    genericFallback: countStatus(items, "generic-fallback"),
    manualReview: countStatus(items, "manual-review"),
    defensivePause: countStatus(items, "defensive-pause"),
    notRun: countStatus(items, "not-run"),
    maintenanceNeeded: items.filter((item) => item.needsMaintenance).length,
  };
}

function buildQuality(
  status: ProfileQualityStatus,
  target: BrokerTarget,
  latestRun: AutomationRun,
  matchedHint: string | undefined,
  needsMaintenance: boolean,
  summary: string,
): BrokerProfileQuality {
  return {
    status,
    scriptProfile: target.scriptProfile,
    latestRunId: latestRun.id,
    matchedHint,
    needsMaintenance,
    summary,
  };
}

function countStatus(items: Array<Pick<BrokerProfileQuality, "status">>, status: ProfileQualityStatus) {
  return items.filter((item) => item.status === status).length;
}

function extractLabelValue(labels: string[], prefix: string) {
  return labels.find((label) => label.startsWith(prefix))?.slice(prefix.length);
}
