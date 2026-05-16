import type {
  Artifact,
  BrokerMatrixRow,
  BusinessDiff,
  ChangeRecord,
  ChangeSeverity,
  HumanTask,
  HumanTaskWithEvidence,
  ProfileQualitySummary,
  VisualDiffDecision,
} from "@/lib/types";

export type OperationalSummaryInput = {
  targetCount: number;
  sourceStatus: string;
  sourceCapturedAt: string;
  targets: number;
  enabledTargets: number;
  runs: number;
  pausedRuns: number;
  openHumanTasks: number;
  changes: number;
};

export type AutomationReportBlocker = {
  brokerId: string;
  brokerName: string;
  reason: string;
  status: string;
  summary: string;
  runId?: string;
  inboxEvidenceCount: number;
  inboxEvidenceStatus: "available" | "missing" | "not-applicable";
};

export type AutomationReport = {
  generatedAt: string;
  title: string;
  coverage: {
    sourceStatus: string;
    sourceCapturedAt: string;
    targets: number;
    enabledTargets: number;
    runs: number;
    pausedRuns: number;
    openHumanTasks: number;
    changes: number;
  };
  profileQuality: ProfileQualitySummary;
  businessChanges: Record<ChangeSeverity, number> & {
    open: number;
  };
  screenshotDiffs: {
    total: number;
    sensitiveRaw: number;
    high: number;
    medium: number;
    low: number;
  };
  visualReview: {
    accepted: number;
    ignored: number;
    needsFollowUp: number;
    new: number;
  };
  inboxEvidence: {
    total: number;
    emailBlockers: number;
    emailBlockersWithEvidence: number;
    emailBlockersMissingEvidence: number;
  };
  blockers: AutomationReportBlocker[];
  highlights: string[];
  markdown: string;
};

export function createAutomationReport({
  generatedAt = new Date().toISOString(),
  summary,
  matrix,
  profileQuality,
  businessDiffs,
  changes,
  visualDiffArtifacts = [],
  visualDiffDecisions = [],
  humanTasks,
}: {
  generatedAt?: string;
  summary: OperationalSummaryInput;
  matrix: BrokerMatrixRow[];
  profileQuality: ProfileQualitySummary;
  businessDiffs: BusinessDiff[];
  changes: ChangeRecord[];
  visualDiffArtifacts?: Artifact[];
  visualDiffDecisions?: VisualDiffDecision[];
  humanTasks: Array<HumanTask | HumanTaskWithEvidence>;
}): AutomationReport {
  const screenshotChanges = changes.filter((change) => change.changedArea.startsWith("Screenshot diff:"));
  const artifactById = new Map(visualDiffArtifacts.map((artifact) => [artifact.id, artifact]));
  const businessChanges = {
    high: countBySeverity(businessDiffs, "high"),
    medium: countBySeverity(businessDiffs, "medium"),
    low: countBySeverity(businessDiffs, "low"),
    open: businessDiffs.filter((diff) => diff.decision === "new" || diff.decision === "needs-follow-up").length,
  };
  const screenshotDiffs = {
    total: screenshotChanges.length,
    sensitiveRaw: screenshotChanges.filter((change) => isSensitiveRawScreenshotChange(change, artifactById)).length,
    high: countBySeverity(screenshotChanges, "high"),
    medium: countBySeverity(screenshotChanges, "medium"),
    low: countBySeverity(screenshotChanges, "low"),
  };
  const visualReview = {
    accepted: visualDiffDecisions.filter((decision) => decision.decision === "accepted").length,
    ignored: visualDiffDecisions.filter((decision) => decision.decision === "ignored").length,
    needsFollowUp: visualDiffDecisions.filter((decision) => decision.decision === "needs-follow-up").length,
    new: visualDiffDecisions.filter((decision) => decision.decision === "new").length,
  };
  const inboxEvidence = summarizeInboxEvidence(humanTasks);
  const blockers = humanTasks
    .filter((task) => task.status === "open" || task.status === "in-progress")
    .map((task) => ({
      brokerId: task.brokerId,
      brokerName: task.brokerName,
      reason: task.reason,
      status: task.status,
      summary: task.instructions,
      runId: task.runId,
      inboxEvidenceCount: inboxEvidenceCount(task),
      inboxEvidenceStatus: inboxEvidenceStatus(task),
    }));
  const highlights = buildHighlights({
    matrix,
    businessDiffs,
    screenshotChanges,
    blockers,
    profileQuality,
  });
  const reportWithoutMarkdown = {
    generatedAt,
    title: "Broker Automation Operational Report",
    coverage: {
      sourceStatus: summary.sourceStatus,
      sourceCapturedAt: summary.sourceCapturedAt,
      targets: summary.targetCount || summary.targets,
      enabledTargets: summary.enabledTargets,
      runs: summary.runs,
      pausedRuns: summary.pausedRuns,
      openHumanTasks: summary.openHumanTasks,
      changes: summary.changes,
    },
    profileQuality,
    businessChanges,
    screenshotDiffs,
    visualReview,
    inboxEvidence,
    blockers,
    highlights,
  };

  return {
    ...reportWithoutMarkdown,
    markdown: renderMarkdown(reportWithoutMarkdown),
  };
}

function countBySeverity<T extends { severity: ChangeSeverity }>(items: T[], severity: ChangeSeverity): number {
  return items.filter((item) => item.severity === severity).length;
}

function isSensitiveRawScreenshotChange(
  change: ChangeRecord,
  artifactById: Map<string, Artifact>,
): boolean {
  if (change.notes?.includes("privacy=sensitive-raw")) {
    return true;
  }

  const artifactId = change.notes?.match(/Visual diff artifact:\s*([^;\s]+)/)?.[1];
  if (artifactId) {
    return artifactById.get(artifactId)?.privacy === "sensitive-raw";
  }

  return false;
}

function buildHighlights({
  matrix,
  businessDiffs,
  screenshotChanges,
  blockers,
  profileQuality,
}: {
  matrix: BrokerMatrixRow[];
  businessDiffs: BusinessDiff[];
  screenshotChanges: ChangeRecord[];
  blockers: AutomationReportBlocker[];
  profileQuality: ProfileQualitySummary;
}): string[] {
  const highlights: string[] = [];
  const highBusinessDiff = businessDiffs.find((diff) => diff.severity === "high");
  if (highBusinessDiff) {
    highlights.push(`${highBusinessDiff.brokerName}: ${highBusinessDiff.title}`);
  }

  const highScreenshotChange = screenshotChanges.find((change) => change.severity === "high");
  if (highScreenshotChange) {
    highlights.push(`${highScreenshotChange.brokerName}: ${highScreenshotChange.changedArea}`);
  }

  const firstBlocker = blockers[0];
  if (firstBlocker) {
    highlights.push(`${firstBlocker.brokerName}: blocked by ${firstBlocker.reason}`);
  }

  if (profileQuality.maintenanceNeeded > 0) {
    const affected = matrix
      .filter((broker) => broker.profileQuality.needsMaintenance)
      .slice(0, 3)
      .map((broker) => broker.name);
    highlights.push(`${profileQuality.maintenanceNeeded} broker profiles need maintenance${affected.length > 0 ? `: ${affected.join(", ")}` : ""}`);
  }

  return highlights.length > 0 ? highlights : ["No critical business-facing changes are open."];
}

function summarizeInboxEvidence(humanTasks: Array<HumanTask | HumanTaskWithEvidence>) {
  const emailBlockers = humanTasks.filter((task) =>
    task.reason === "email" && (task.status === "open" || task.status === "in-progress")
  );
  const emailBlockersWithEvidence = emailBlockers.filter((task) => inboxEvidenceCount(task) > 0).length;

  return {
    total: humanTasks.reduce((sum, task) => sum + inboxEvidenceCount(task), 0),
    emailBlockers: emailBlockers.length,
    emailBlockersWithEvidence,
    emailBlockersMissingEvidence: emailBlockers.length - emailBlockersWithEvidence,
  };
}

function inboxEvidenceCount(task: HumanTask | HumanTaskWithEvidence) {
  return "inboxEvidence" in task ? task.inboxEvidence.length : 0;
}

function inboxEvidenceStatus(task: HumanTask | HumanTaskWithEvidence): AutomationReportBlocker["inboxEvidenceStatus"] {
  if (task.reason !== "email") {
    return "not-applicable";
  }

  return inboxEvidenceCount(task) > 0 ? "available" : "missing";
}

export function renderReportCsv(report: AutomationReport): string {
  const rows: Array<[string, string | number]> = [
    ["generated_at", report.generatedAt],
    ["coverage.source_status", report.coverage.sourceStatus],
    ["coverage.source_captured_at", report.coverage.sourceCapturedAt],
    ["coverage.targets", report.coverage.targets],
    ["coverage.enabled_targets", report.coverage.enabledTargets],
    ["coverage.runs", report.coverage.runs],
    ["coverage.paused_runs", report.coverage.pausedRuns],
    ["coverage.open_human_tasks", report.coverage.openHumanTasks],
    ["coverage.changes", report.coverage.changes],
    ["profile_quality.total", report.profileQuality.total],
    ["profile_quality.profile_hit", report.profileQuality.profileHit],
    ["profile_quality.generic_fallback", report.profileQuality.genericFallback],
    ["profile_quality.manual_review", report.profileQuality.manualReview],
    ["profile_quality.defensive_pause", report.profileQuality.defensivePause],
    ["profile_quality.not_run", report.profileQuality.notRun],
    ["profile_quality.maintenance_needed", report.profileQuality.maintenanceNeeded],
    ["business_changes.high", report.businessChanges.high],
    ["business_changes.medium", report.businessChanges.medium],
    ["business_changes.low", report.businessChanges.low],
    ["business_changes.open", report.businessChanges.open],
    ["screenshot_diffs.total", report.screenshotDiffs.total],
    ["screenshot_diffs.sensitive_raw", report.screenshotDiffs.sensitiveRaw],
    ["screenshot_diffs.high", report.screenshotDiffs.high],
    ["screenshot_diffs.medium", report.screenshotDiffs.medium],
    ["screenshot_diffs.low", report.screenshotDiffs.low],
    ["visual_review.accepted", report.visualReview.accepted],
    ["visual_review.ignored", report.visualReview.ignored],
    ["visual_review.needs_follow_up", report.visualReview.needsFollowUp],
    ["visual_review.new", report.visualReview.new],
    ["inbox_evidence.total", report.inboxEvidence.total],
    ["inbox_evidence.email_blockers", report.inboxEvidence.emailBlockers],
    ["inbox_evidence.email_blockers_with_evidence", report.inboxEvidence.emailBlockersWithEvidence],
    ["inbox_evidence.email_blockers_missing_evidence", report.inboxEvidence.emailBlockersMissingEvidence],
    ["blockers.total", report.blockers.length],
  ];

  return [["metric", "value"], ...rows]
    .map((row) => row.map((value) => escapeCsvValue(String(value))).join(","))
    .join("\n");
}

function escapeCsvValue(value: string): string {
  if (!/[",\n\r]/.test(value)) {
    return value;
  }

  return `"${value.replaceAll("\"", "\"\"")}"`;
}

function renderMarkdown(report: Omit<AutomationReport, "markdown">): string {
  const lines = [
    `# ${report.title}`,
    "",
    `Generated: ${report.generatedAt}`,
    "",
    "## Coverage",
    "",
    `- Targets: ${report.coverage.targets}`,
    `- Enabled targets: ${report.coverage.enabledTargets}`,
    `- Runs: ${report.coverage.runs}`,
    `- Paused runs: ${report.coverage.pausedRuns}`,
    `- Open human tasks: ${report.coverage.openHumanTasks}`,
    `- BestBrokers source: ${report.coverage.sourceStatus} (${report.coverage.sourceCapturedAt})`,
    "",
    "## Highlights",
    "",
    ...report.highlights.map((highlight) => `- ${highlight}`),
    "",
    "## Business Changes",
    "",
    `- High: ${report.businessChanges.high}`,
    `- Medium: ${report.businessChanges.medium}`,
    `- Low: ${report.businessChanges.low}`,
    `- Open decisions: ${report.businessChanges.open}`,
    "",
    "## Screenshot Diffs",
    "",
    `- Total: ${report.screenshotDiffs.total}`,
    `- Sensitive raw test artifacts: ${report.screenshotDiffs.sensitiveRaw}`,
    `- Accepted baselines: ${report.visualReview.accepted}`,
    `- Baselines needing follow-up: ${report.visualReview.needsFollowUp}`,
    "",
    "## Inbox Evidence",
    "",
    `- Total evidence items: ${report.inboxEvidence.total}`,
    `- Email blockers with inbox evidence: ${report.inboxEvidence.emailBlockersWithEvidence}/${report.inboxEvidence.emailBlockers}`,
    `- Email blockers missing evidence: ${report.inboxEvidence.emailBlockersMissingEvidence}`,
    "",
    "## Blockers",
    "",
    ...(
      report.blockers.length > 0
        ? report.blockers.map((blocker) => `- ${blocker.brokerName}: ${blocker.reason} (${blocker.status}${blocker.reason === "email" ? `, inbox evidence ${blocker.inboxEvidenceStatus}` : ""})`)
        : ["- None"]
    ),
  ];

  return lines.join("\n");
}
