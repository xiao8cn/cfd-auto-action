import { ActionPanel } from "@/components/action-panel";
import { Metric, statusTone } from "@/components/portal-ui";
import { PortalShell } from "@/components/portal-shell";
import { createAnalysisInsights } from "@/lib/analysis-insights";
import { summarizeProfileQuality } from "@/lib/profile-quality";
import { getAutomationReport, getBrokerMatrix, getOperationalSummary, listBusinessDiffs, listHumanTasks } from "@/lib/store";
import { AlertTriangle, BarChart3, Check, CirclePause, Clock3, FileDiff, Globe2, History, Lock, Settings, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";

export default async function Home() {
  const t = await getTranslations();
  const [summary, matrix, humanTasks, businessDiffs, report] = await Promise.all([
    getOperationalSummary(),
    getBrokerMatrix(),
    listHumanTasks(),
    listBusinessDiffs(),
    getAutomationReport(),
  ]);
  const profileQualitySummary = summarizeProfileQuality(matrix.map((broker) => broker.profileQuality));
  const analysisInsights = createAnalysisInsights({
    generatedAt: report.generatedAt,
    matrix,
    businessDiffs,
    humanTasks,
  });

  return (
    <PortalShell active="dashboard">
      <div className="topbar">
        <div>
          <p className="eyebrow">{t("hero.eyebrow")}</p>
          <h2>{t("hero.title")}</h2>
          <p>{t("hero.description")}</p>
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

      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("sections.operationalReport")}</h3>
            <p>{t("sections.operationalReportDesc")}</p>
          </div>
          <Link className="artifact-link" href="/reports">{t("nav.report")}</Link>
        </div>
        <div className="quality-summary" aria-label="Report counters">
          <Metric icon={<AlertTriangle size={15} />} label={t("report.openBusinessChanges")} value={report.businessChanges.open} />
          <Metric icon={<FileDiff size={15} />} label={t("report.screenshotDiffs")} value={report.screenshotDiffs.total} />
          <Metric icon={<Lock size={15} />} label={t("report.sensitiveRaw")} value={report.screenshotDiffs.sensitiveRaw} />
          <Metric icon={<Check size={15} />} label={t("report.acceptedBaselines")} value={report.visualReview.accepted} />
          <Metric icon={<CirclePause size={15} />} label={t("report.blockers")} value={report.blockers.length} />
          <Metric icon={<Settings size={15} />} label={t("report.profileMaintenance")} value={report.profileQuality.maintenanceNeeded} />
        </div>
        <div className="change-list">
          {report.highlights.slice(0, 4).map((highlight) => (
            <article className="change" key={highlight}>
              <h4>{t("report.highlight")}</h4>
              <p>{highlight}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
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
          <Metric icon={<BarChart3 size={15} />} label={t("analysis.riskyStages")} value={analysisInsights.stageRisks.length} />
        </div>
        <div className="change-list">
          {analysisInsights.priorityQueue.slice(0, 5).map((item, index) => (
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
      </section>

      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("sections.profileQuality")}</h3>
            <p>{t("profileQuality.description")}</p>
          </div>
          <Link className="artifact-link" href="/brokers">{t("nav.matrix")}</Link>
        </div>
        <div className="quality-summary" aria-label="Profile match quality counters">
          <Metric icon={<Check size={15} />} label={t("profileQuality.profileHit")} value={profileQualitySummary.profileHit} />
          <Metric icon={<AlertTriangle size={15} />} label={t("profileQuality.genericFallback")} value={profileQualitySummary.genericFallback} />
          <Metric icon={<CirclePause size={15} />} label={t("profileQuality.manualReview")} value={profileQualitySummary.manualReview} />
          <Metric icon={<Lock size={15} />} label={t("profileQuality.defensivePause")} value={profileQualitySummary.defensivePause} />
          <Metric icon={<Clock3 size={15} />} label={t("profileQuality.notRun")} value={profileQualitySummary.notRun} />
        </div>
        <div className="change-list">
          {matrix.filter((broker) => broker.profileQuality.needsMaintenance).slice(0, 5).map((broker) => (
            <article className="change" key={broker.id}>
              <h4>
                {broker.name} <span className={`badge ${statusTone[broker.profileQuality.status]}`}>{t(`profileQualityStatus.${broker.profileQuality.status}`)}</span>
              </h4>
              <p>{broker.profileQuality.summary}</p>
            </article>
          ))}
        </div>
      </section>
    </PortalShell>
  );
}
