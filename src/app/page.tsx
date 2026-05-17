import { ActionPanel } from "@/components/action-panel";
import { BatchRunsPanel } from "@/components/batch-runs-panel";
import { BrowserSessionOpenActions } from "@/components/browser-session-open-actions";
import { BusinessDiffActions } from "@/components/business-diff-actions";
import { ChangeRecordActions } from "@/components/change-record-actions";
import { HumanTaskActions } from "@/components/human-task-actions";
import { InboxBatchImportActions } from "@/components/inbox-batch-import-actions";
import { ResumeCheckpointActions } from "@/components/resume-checkpoint-actions";
import { SettingsPanel } from "@/components/settings-panel";
import { TargetAuditActions } from "@/components/target-audit-actions";
import { createAnalysisInsights } from "@/lib/analysis-insights";
import { getAssistedObservationTemplate } from "@/lib/assisted-observation-template";
import { summarizeProfileQuality } from "@/lib/profile-quality";
import { getAutomationReport, getAutomationSettings, getBrokerMatrix, getOperationalSummary, getRunDetail, getRunnerWorkerHealth, listBrowserSessions, listBusinessDiffs, listChanges, listHumanTasks, listResumeCheckpoints, listRunBatches, listRunnerWorkerExecutions, listRuns, listSchedulerExecutions, listSecurityAuditEvents } from "@/lib/store";
import type { FlowStage, StepStatus } from "@/lib/types";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Check,
  CirclePause,
  Clock3,
  Database,
  FileDiff,
  Globe2,
  History,
  ListChecks,
  Lock,
  Play,
  Settings,
  ShieldCheck,
  ExternalLink,
  FileText,
  Table2,
} from "lucide-react";

const statusTone: Record<string, string> = {
  completed: "green",
  passed: "green",
  paused: "yellow",
  running: "blue",
  failed: "red",
  confirmed: "green",
  "needs-review": "yellow",
  pending: "blue",
  open: "yellow",
  consumed: "green",
  "needs-follow-up": "yellow",
  accepted: "green",
  ignored: "",
  new: "blue",
  "profile-hit": "green",
  "generic-fallback": "yellow",
  "manual-review": "red",
  "defensive-pause": "blue",
  "not-run": "",
};

export default async function Home() {
  const t = await getTranslations();

  const stageLabels: Array<[FlowStage, string]> = [
    ["official-site", t("stages.official-site")],
    ["signup", t("stages.signup")],
    ["email-verification", t("stages.email-verification")],
    ["profile", t("stages.profile")],
    ["suitability", t("stages.suitability")],
    ["kyc", t("stages.kyc")],
    ["poa", t("stages.poa")],
  ];

  const [summary, matrix, runs, humanTasks, browserSessions, changes, batches, resumeCheckpoints, businessDiffs, settings, report, workerHealth, workerExecutions, schedulerExecutions, securityAuditEvents] = await Promise.all([
    getOperationalSummary(),
    getBrokerMatrix(),
    listRuns(),
    listHumanTasks(),
    listBrowserSessions(),
    listChanges(),
    listRunBatches(),
    listResumeCheckpoints(),
    listBusinessDiffs(),
    getAutomationSettings(),
    getAutomationReport(),
    getRunnerWorkerHealth(),
    listRunnerWorkerExecutions(5),
    listSchedulerExecutions(5),
    listSecurityAuditEvents(6),
  ]);
  const profileQualitySummary = summarizeProfileQuality(matrix.map((broker) => broker.profileQuality));
  const analysisInsights = createAnalysisInsights({
    generatedAt: report.generatedAt,
    matrix,
    businessDiffs,
    humanTasks,
  });
  const latestDetail = runs[0] ? await getRunDetail(runs[0].id) : undefined;
  const sessionsByTaskId = new Map(browserSessions.map((session) => [session.humanTaskId, session]));

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Bot size={20} />
          </div>
          <div>
            <h1>{t("brand.title")}</h1>
            <p>{t("brand.subtitle")}</p>
          </div>
        </div>
        <nav className="nav" aria-label="Primary navigation">
          <a className="nav-item active" href="#dashboard">
            <BarChart3 size={16} /> {t("nav.dashboard")}
          </a>
          <a className="nav-item" href="#source">
            <Database size={16} /> {t("nav.source")}
          </a>
          <a className="nav-item" href="#matrix">
            <ListChecks size={16} /> {t("nav.matrix")}
          </a>
          <a className="nav-item" href="#batches">
            <Play size={16} /> {t("nav.batches")}
          </a>
          <a className="nav-item" href="#report">
            <FileText size={16} /> {t("nav.report")}
          </a>
          <a className="nav-item" href="#analysis">
            <BarChart3 size={16} /> {t("nav.analysis")}
          </a>
          <a className="nav-item" href="#tasks">
            <CirclePause size={16} /> {t("nav.tasks")}
          </a>
          <a className="nav-item" href="#changes">
            <FileDiff size={16} /> {t("nav.changes")}
          </a>
          <a className="nav-item" href="#settings">
            <Settings size={16} /> {t("nav.settings")}
          </a>
        </nav>
      </aside>

      <main className="main" id="dashboard">
        <div className="topbar">
          <div>
            <p className="eyebrow">{t("hero.eyebrow")}</p>
            <h2>{t("hero.title")}</h2>
            <p>
              {t("hero.description")}
            </p>
          </div>
          <ActionPanel firstBrokerId={matrix[0]?.id ?? "activtrades"} />
        </div>

        <section className="grid metrics" aria-label="Operational summary">
          <Metric icon={<Globe2 size={15} />} label={t("metrics.targetCount")} value={summary.targetCount} />
          <Metric icon={<ShieldCheck size={15} />} label={t("metrics.enabledBrokers")} value={summary.enabledTargets} />
          <Metric icon={<Clock3 size={15} />} label={t("metrics.runsRecorded")} value={summary.runs} />
          <Metric icon={<CirclePause size={15} />} label={t("metrics.pausedRuns")} value={summary.pausedRuns} />
          <Metric icon={<AlertTriangle size={15} />} label={t("metrics.humanTasks")} value={summary.openHumanTasks} />
          <Metric icon={<History size={15} />} label={t("metrics.changes")} value={summary.changes} />
        </section>

        <section className="section" id="report">
          <div className="section-header">
            <div>
              <h3>{t("sections.operationalReport")}</h3>
              <p>{t("sections.operationalReportDesc")}</p>
            </div>
            <div className="stage-grid" aria-label="Report exports">
              <a className="artifact-link" href="/api/reports/summary" target="_blank">
                <ExternalLink size={14} />
                {t("report.openJson")}
              </a>
              <a className="artifact-link" href="/api/reports/summary?format=markdown" target="_blank">
                <FileText size={14} />
                {t("report.openMarkdown")}
              </a>
              <a className="artifact-link" href="/api/reports/summary?format=csv" target="_blank">
                <Table2 size={14} />
                {t("report.openCsv")}
              </a>
            </div>
          </div>
          <div className="quality-summary" aria-label="Report counters">
            <Metric icon={<AlertTriangle size={15} />} label={t("report.openBusinessChanges")} value={report.businessChanges.open} />
            <Metric icon={<FileDiff size={15} />} label={t("report.screenshotDiffs")} value={report.screenshotDiffs.total} />
            <Metric icon={<Lock size={15} />} label={t("report.sensitiveRaw")} value={report.screenshotDiffs.sensitiveRaw} />
            <Metric icon={<Check size={15} />} label={t("report.acceptedBaselines")} value={report.visualReview.accepted} />
            <Metric icon={<AlertTriangle size={15} />} label={t("report.followUpBaselines")} value={report.visualReview.needsFollowUp} />
            <Metric icon={<Check size={15} />} label={t("report.inboxEvidenceCoverage")} value={`${report.inboxEvidence.emailBlockersWithEvidence}/${report.inboxEvidence.emailBlockers}`} />
            <Metric icon={<Play size={15} />} label={t("report.signupPreflightReached")} value={report.signupPreflight.reached} />
            <Metric icon={<CirclePause size={15} />} label={t("report.signupPreflightBlocked")} value={report.signupPreflight.blocked} />
            <Metric icon={<AlertTriangle size={15} />} label={t("report.signupPreflightFailed")} value={report.signupPreflight.navigationFailed} />
            <Metric icon={<CirclePause size={15} />} label={t("report.signupPreflightSamePage")} value={report.signupPreflight.samePageHandoff} />
            <Metric icon={<CirclePause size={15} />} label={t("report.blockers")} value={report.blockers.length} />
            <Metric icon={<Settings size={15} />} label={t("report.profileMaintenance")} value={report.profileQuality.maintenanceNeeded} />
          </div>
          <div className="change-list">
            {report.highlights.map((highlight) => (
              <article className="change" key={highlight}>
                <h4>{t("report.highlight")}</h4>
                <p>{highlight}</p>
              </article>
            ))}
            {report.blockers.slice(0, 5).map((blocker) => (
              <article className="change" key={`${blocker.runId}-${blocker.reason}-${blocker.brokerId}`}>
                <h4>
                  {blocker.brokerName} <span className="badge yellow">{t(`taskReason.${blocker.reason}`)}</span>{" "}
                  <span className={`badge ${statusTone[blocker.status]}`}>{t(`taskStatus.${blocker.status}`)}</span>
                </h4>
                <p>{blocker.summary}</p>
                {blocker.reason === "email" ? (
                  <p className="mono">
                    {t("report.inboxEvidenceStatus")}: {t(`inboxEvidenceStatus.${blocker.inboxEvidenceStatus}`)} · {blocker.inboxEvidenceCount}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </section>

        <section className="section" id="analysis">
          <div className="section-header">
            <div>
              <h3>{t("sections.analysisInsights")}</h3>
              <p>{t("sections.analysisInsightsDesc")}</p>
            </div>
            <span className="badge blue">{analysisInsights.generatedAt}</span>
          </div>
          <div className="quality-summary" aria-label="Analysis summary">
            <Metric icon={<AlertTriangle size={15} />} label={t("analysis.priorityItems")} value={analysisInsights.priorityQueue.length} />
            <Metric icon={<Globe2 size={15} />} label={t("analysis.riskyBrokers")} value={analysisInsights.brokerRisks.length} />
            <Metric icon={<ListChecks size={15} />} label={t("analysis.riskyStages")} value={analysisInsights.stageRisks.length} />
          </div>
          <div className="change-list">
            {analysisInsights.priorityQueue.slice(0, 6).map((item, index) => (
              <article className="change" key={`${item.brokerId ?? "global"}-${item.stage ?? "none"}-${item.title}-${index}`}>
                <h4>
                  {item.brokerName ?? t("analysis.global")} <span className={`badge ${item.severity === "high" ? "red" : item.severity === "medium" ? "yellow" : "blue"}`}>{t(`severity.${item.severity}`)}</span>
                  {item.stage ? <span className="badge blue">{t(`stages.${item.stage}`)}</span> : null}
                </h4>
                <p><strong>{item.title}</strong>: {item.summary}</p>
              </article>
            ))}
            {analysisInsights.priorityQueue.length === 0 ? <p className="muted">{t("analysis.noPriorityItems")}</p> : null}
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("table.broker")}</th>
                  <th>{t("analysis.score")}</th>
                  <th>{t("analysis.openBusinessDiffs")}</th>
                  <th>{t("analysis.openHumanTasks")}</th>
                  <th>{t("analysis.reasons")}</th>
                </tr>
              </thead>
              <tbody>
                {analysisInsights.brokerRisks.map((risk) => (
                  <tr key={risk.brokerId}>
                    <td>{risk.brokerName}</td>
                    <td><span className={`badge ${risk.score >= 7 ? "red" : risk.score >= 3 ? "yellow" : "blue"}`}>{risk.score}</span></td>
                    <td>{risk.openBusinessDiffs}</td>
                    <td>{risk.openHumanTasks}</td>
                    <td className="muted">{risk.reasons.join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="analysis-stage-grid" aria-label="Stage risk summary">
            {analysisInsights.stageRisks.map((stage) => (
              <span className="stage-chip" key={stage.stage}>
                {t(`stages.${stage.stage}`)} · H{stage.high}/M{stage.medium}/L{stage.low} · {t("analysis.open")} {stage.open}
              </span>
            ))}
          </div>
        </section>

        <section className="section" id="profile-quality">
          <div className="section-header">
            <div>
              <h3>{t("sections.profileQuality")}</h3>
              <p>{t("profileQuality.description")}</p>
            </div>
            <span className={`badge ${profileQualitySummary.maintenanceNeeded > 0 ? "yellow" : "green"}`}>
              {t("profileQuality.maintenanceNeeded")}: {profileQualitySummary.maintenanceNeeded}
            </span>
          </div>
          <div className="quality-summary" aria-label="Profile match quality counters">
            <Metric icon={<Check size={15} />} label={t("profileQuality.profileHit")} value={profileQualitySummary.profileHit} />
            <Metric icon={<AlertTriangle size={15} />} label={t("profileQuality.genericFallback")} value={profileQualitySummary.genericFallback} />
            <Metric icon={<CirclePause size={15} />} label={t("profileQuality.manualReview")} value={profileQualitySummary.manualReview} />
            <Metric icon={<Lock size={15} />} label={t("profileQuality.defensivePause")} value={profileQualitySummary.defensivePause} />
            <Metric icon={<Clock3 size={15} />} label={t("profileQuality.notRun")} value={profileQualitySummary.notRun} />
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("table.broker")}</th>
                  <th>{t("table.scriptProfile")}</th>
                  <th>{t("table.profileQuality")}</th>
                  <th>{t("table.matchedHint")}</th>
                  <th>{t("table.latestSummary")}</th>
                </tr>
              </thead>
              <tbody>
                {matrix.map((broker) => (
                  <tr key={broker.id}>
                    <td>
                      <a href={`/brokers/${broker.id}`}>
                        <strong>{broker.name}</strong>
                      </a>
                    </td>
                    <td className="mono">{broker.profileQuality.scriptProfile}</td>
                    <td>
                      <span className={`badge ${statusTone[broker.profileQuality.status]}`}>
                        {t(`profileQualityStatus.${broker.profileQuality.status}`)}
                      </span>
                    </td>
                    <td className="mono">{broker.profileQuality.matchedHint ?? "-"}</td>
                    <td className="muted">{broker.profileQuality.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="section" id="batches">
          <div className="section-header">
            <div>
              <h3>{t("sections.batchRuns")}</h3>
              <p>{t("sections.batchRunsDesc")}</p>
            </div>
            <span className="badge blue">{batches.length}</span>
          </div>
          <BatchRunsPanel
            brokers={matrix.filter((broker) => broker.enabled).map((broker) => ({ id: broker.id, name: broker.name }))}
            batches={batches}
            workerHealth={workerHealth}
            workerExecutions={workerExecutions}
            defaultRunMode={settings.defaultRunMode}
          />
        </section>

        <section className="section" id="source">
          <div className="section-header">
            <div>
              <h3>{t("sections.sourceMonitor")}</h3>
              <p>
                {t("source.statusLabel")}: <span className={`badge ${summary.sourceStatus === "live" ? "green" : "yellow"}`}>{t(`sourceStatus.${summary.sourceStatus}`)}</span>{" "}
                {t("source.capturedAt")} <span className="mono">{summary.sourceCapturedAt}</span>
              </p>
            </div>
            <span className="badge blue">{t("source.targetPool")}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("table.rank")}</th>
                  <th>{t("table.broker")}</th>
                  <th>{t("table.officialSite")}</th>
                  <th>{t("table.licenses")}</th>
                  <th>{t("table.audit")}</th>
                  <th>{t("table.scriptProfile")}</th>
                  <th>{t("table.lastRun")}</th>
                  <th>{t("table.openTasks")}</th>
                </tr>
              </thead>
              <tbody>
                {matrix.map((broker) => (
                  <tr key={broker.id}>
                    <td className="mono">#{broker.bestBrokersRank}</td>
                    <td>
                      <div className="broker-cell">
                        <a href={`/brokers/${broker.id}`}>
                          <strong>{broker.name}</strong>
                        </a>
                        <a className="muted" href={broker.bestBrokersReviewUrl} target="_blank">
                          {t("table.review")}
                        </a>
                      </div>
                    </td>
                    <td>
                      <a href={broker.canonicalUrl} target="_blank">
                        {broker.canonicalUrl.replace(/^https?:\/\//, "")}
                      </a>
                    </td>
                    <td>
                      <span className="muted">{broker.jurisdictions.length > 0 ? broker.jurisdictions.join(", ") : "-"}</span>
                    </td>
                    <td>
                      <div className="audit-cell">
                        <span className={`badge ${statusTone[broker.auditStatus]}`}>{t(`auditStatus.${broker.auditStatus}`)}</span>
                        <TargetAuditActions brokerId={broker.id} enabled={broker.enabled} />
                      </div>
                    </td>
                    <td className="mono">{broker.scriptProfile}</td>
                    <td>
                      {broker.latestRun ? (
                        <span className={`badge ${statusTone[broker.latestRun.status]}`}>{t(`status.${broker.latestRun.status}`)}</span>
                      ) : (
                        <span className="badge">{t("status.notRun")}</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${broker.openHumanTasks > 0 ? "yellow" : ""}`}>{broker.openHumanTasks}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="section" id="matrix">
          <div className="section-header">
            <div>
              <h3>{t("sections.brokerMatrix")}</h3>
              <p>{t("sections.brokerMatrixDesc")}</p>
            </div>
            <div className="stage-grid" aria-label="Stage legend">
              {stageLabels.map(([, label]) => (
                <span className="badge" key={label}>
                  {label}
                </span>
              ))}
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("table.broker")}</th>
                  <th>{t("table.stages")}</th>
                  <th>{t("table.latestSummary")}</th>
                  <th>{t("metrics.changes")}</th>
                </tr>
              </thead>
              <tbody>
                {matrix.map((broker) => (
                  <tr key={broker.id}>
                    <td>
                      <strong>{broker.name}</strong>
                    </td>
                    <td>
                      <div className="stage-grid">
                        {stageLabels.map(([stage, label]) => (
                          <StageDot key={stage} status={broker.stageStatuses[stage]} label={label} translatedStatus={t(`status.${broker.stageStatuses[stage]}`)} />
                        ))}
                      </div>
                    </td>
                    <td className="muted">{broker.latestRun?.summary ?? t("errors.runNotFound")}</td>
                    <td>
                      <span className={`badge ${broker.changeCount > 0 ? "blue" : ""}`}>{broker.changeCount}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="two-col">
          <section className="section">
            <div className="section-header">
              <div>
                <h3>{t("sections.latestRun")}</h3>
                <p>{t("sections.latestRunDesc")}</p>
              </div>
              {latestDetail ? <span className={`badge ${statusTone[latestDetail.run.status]}`}>{t(`status.${latestDetail.run.status}`)}</span> : null}
            </div>
            <div className="timeline">
              {latestDetail?.steps.map((step) => (
                <article className="timeline-item" key={step.id}>
                  <div>
                    <span className={`badge ${statusTone[step.status]}`}>{t(`status.${step.status}`)}</span>
                    <p className="mono">{step.stage}</p>
                  </div>
                  <div>
                    <h4>{step.url}</h4>
                    <p>{step.notes}</p>
                  </div>
                  {step.sensitive ? (
                    <span className="badge red">
                      <Lock size={13} /> {t("privacy.sensitive")}
                    </span>
                  ) : (
                    <span className="badge green">
                      <Check size={13} /> {t("privacy.capturable")}
                    </span>
                  )}
                </article>
              )) ?? <p className="muted">{t("errors.runNotFound")}</p>}
            </div>
            {latestDetail ? (
              <div className="artifact-list">
                <h4>{t("sections.artifacts")}</h4>
                {latestDetail.artifacts.length > 0 ? (
                  latestDetail.artifacts.map((artifact) => (
                    <article className="artifact-card" key={artifact.id}>
                      <div className="artifact-meta">
                        <span className={`badge ${artifact.privacy === "skipped-sensitive" || artifact.privacy === "sensitive-raw" ? "red" : "green"}`}>{t(`artifactPrivacy.${artifact.privacy}`)}</span>
                        <span className="badge">{t(`artifactKind.${artifact.kind}`)}</span>
                      </div>
                      <p className="mono">{artifact.id}</p>
                      {artifact.privacy === "skipped-sensitive" ? (
                        <p className="muted">{artifact.skippedReason ?? t("privacy.skippedReason")}</p>
                      ) : (
                        <a className="artifact-link" href={`/api/artifacts/${artifact.id}`} target="_blank">
                          <ExternalLink size={14} />
                          {t("artifacts.open")}
                        </a>
                      )}
                      {artifact.kind === "screenshot" && artifact.privacy !== "skipped-sensitive" ? (
                        <Image
                          className="artifact-preview"
                          src={`/api/artifacts/${artifact.id}`}
                          alt={artifact.id}
                          width={720}
                          height={420}
                          unoptimized
                        />
                      ) : null}
                    </article>
                  ))
                ) : (
                  <p className="muted">{t("artifacts.empty")}</p>
                )}
              </div>
            ) : null}
          </section>

          <section className="section" id="tasks">
            <div className="section-header">
              <div>
                <h3>{t("sections.humanTasks")}</h3>
                <p>{t("sections.humanTasksDesc")}</p>
              </div>
              <InboxBatchImportActions />
            </div>
            <div className="task-list">
              {humanTasks.map((task) => (
                <article className="task" key={task.id}>
                  <h4>
                    {task.brokerName} <span className="badge yellow">{t(`taskReason.${task.reason}`)}</span>{" "}
                    <span className={`badge ${statusTone[task.status]}`}>{t(`taskStatus.${task.status}`)}</span>
                  </h4>
                  <p>{task.instructions}</p>
                  <p className="mono">{task.browserSessionRef}</p>
                  {task.auditTrail.length > 0 ? <p>{task.auditTrail.at(-1)}</p> : null}
                  {task.inboxEvidence.length > 0 ? (
                    <div className="evidence-list">
                      <strong>{t("tasks.inboxEvidence")}</strong>
                      {task.inboxEvidence.map((evidence) => (
                        <div className="evidence-item" key={evidence.id}>
                          <p className="mono">{evidence.subject}</p>
                          <p>{evidence.redactedTextPreview}</p>
                          <span className="badge blue">{t("tasks.evidenceLinks")}: {evidence.links.length}</span>
                          {evidence.code ? <span className="badge yellow">{t("tasks.evidenceCodeDetected")}</span> : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {sessionsByTaskId.get(task.id) ? (
                    <div className="session-box">
                      <strong>{t("browserSessions.handoff")}</strong>
                      <p className="mono">{sessionsByTaskId.get(task.id)?.handoffUrl}</p>
                      <p className="mono">{sessionsByTaskId.get(task.id)?.storageStatePath}</p>
                      <p>{sessionsByTaskId.get(task.id)?.takeoverInstructions}</p>
                      <span className={`badge ${statusTone[sessionsByTaskId.get(task.id)?.status ?? ""]}`}>
                        {sessionsByTaskId.get(task.id)?.status}
                      </span>
                      {sessionsByTaskId.get(task.id) ? (
                        <BrowserSessionOpenActions
                          sessionId={sessionsByTaskId.get(task.id)!.id}
                          status={sessionsByTaskId.get(task.id)!.status}
                        />
                      ) : null}
                    </div>
                  ) : null}
                  <HumanTaskActions
                    taskId={task.id}
                    status={task.status}
                    reason={task.reason}
                    inboxEvidenceCount={task.inboxEvidence.length}
                    template={getAssistedObservationTemplate({
                      brokerId: task.brokerId,
                      brokerName: task.brokerName,
                      reason: task.reason,
                    })}
                  />
                </article>
              ))}
              {humanTasks.length === 0 ? <p className="muted">{t("errors.taskNotFound")}</p> : null}
              {resumeCheckpoints.length > 0 ? (
                <>
                  <h4>{t("sections.resumeCheckpoints")}</h4>
                  {resumeCheckpoints.slice(0, 5).map((checkpoint) => (
                    <article className="task" key={checkpoint.id}>
                      <h4>
                        {checkpoint.brokerName} <span className={`badge ${statusTone[checkpoint.status]}`}>{t(`resumeStatus.${checkpoint.status}`)}</span>
                      </h4>
                      <p className="mono">{checkpoint.id}</p>
                      <p>{checkpoint.auditTrail.at(-1)}</p>
                      <ResumeCheckpointActions checkpointId={checkpoint.id} status={checkpoint.status} />
                    </article>
                  ))}
                </>
              ) : null}
            </div>
          </section>
        </div>

        <section className="section" id="business-diffs">
          <div className="section-header">
            <div>
              <h3>{t("sections.businessDiffs")}</h3>
              <p>{t("sections.businessDiffsDesc")}</p>
            </div>
            <a className="artifact-link" href="/business-diffs">{t("businessDiff.openFullLog")}</a>
          </div>
          <div className="change-list">
            {businessDiffs.map((diff) => (
              <article className="change" key={diff.id}>
                <h4>
                  {diff.brokerName} <span className={`badge ${diff.severity === "high" ? "red" : diff.severity === "medium" ? "yellow" : "blue"}`}>{t(`severity.${diff.severity}`)}</span>{" "}
                  <span className={`badge ${statusTone[diff.decision]}`}>{t(`businessDecision.${diff.decision}`)}</span>
                </h4>
                <p>
                  <strong>{diff.title}</strong>: {diff.summary}
                </p>
                <BusinessDiffActions diffId={diff.id} />
              </article>
            ))}
            {businessDiffs.length === 0 ? <p className="muted">{t("businessDiff.empty")}</p> : null}
          </div>
        </section>

        <section className="section" id="changes">
          <div className="section-header">
            <div>
              <h3>{t("sections.changeLog")}</h3>
              <p>{t("sections.changeLogDesc")}</p>
            </div>
          </div>
          <div className="change-list">
            {changes.map((change) => (
              <article className="change" key={change.id}>
                <h4>
                  {change.brokerName} <span className={`badge ${change.severity === "high" ? "red" : change.severity === "medium" ? "yellow" : "blue"}`}>{t(`severity.${change.severity}`)}</span>{" "}
                  <span className={`badge ${statusTone[change.analystDecision]}`}>{t(`businessDecision.${change.analystDecision}`)}</span>
                </h4>
                <p>
                  <strong>{change.changedArea}</strong>: {change.summary}
                </p>
                {change.notes ? <p>{change.notes}</p> : null}
                <ChangeRecordActions changeId={change.id} />
              </article>
            ))}
          </div>
        </section>

        <section className="section" id="settings">
          <div className="section-header">
            <div>
              <h3>{t("sections.settings")}</h3>
              <p>{t("settings.description")}</p>
            </div>
          </div>
          <SettingsPanel
            settings={settings}
            schedulerExecutions={schedulerExecutions}
            securityAuditEvents={securityAuditEvents}
          />
          <p className="footer-note">
            {t("safety")}
          </p>
        </section>
      </main>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div className="metric">
      <span className="label">
        {icon}
        {label}
      </span>
      <strong>{value}</strong>
    </div>
  );
}

function StageDot({ status, label, translatedStatus }: { status: StepStatus | "not-run"; label: string; translatedStatus: string }) {
  return (
    <span className={`stage-dot ${status}`} title={`${label}: ${translatedStatus}`} aria-label={`${label}: ${translatedStatus}`}>
      {status === "passed" ? <Check size={12} /> : status === "paused" ? <CirclePause size={12} /> : status === "failed" ? "!" : label.slice(0, 1)}
    </span>
  );
}
