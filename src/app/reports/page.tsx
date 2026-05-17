import { Metric, statusTone } from "@/components/portal-ui";
import { PortalShell } from "@/components/portal-shell";
import { getAutomationReport } from "@/lib/store";
import { AlertTriangle, Check, CirclePause, ExternalLink, FileDiff, FileText, Lock, Play, Settings, Table2 } from "lucide-react";
import { getTranslations } from "next-intl/server";

export default async function ReportsPage() {
  const t = await getTranslations();
  const report = await getAutomationReport();

  return (
    <PortalShell active="reports">
      <section className="section">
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
          {report.blockers.slice(0, 8).map((blocker) => (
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
    </PortalShell>
  );
}
