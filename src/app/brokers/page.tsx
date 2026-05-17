import { PortalShell } from "@/components/portal-shell";
import { Metric, StageDot, stageLabels, statusTone } from "@/components/portal-ui";
import { summarizeProfileQuality } from "@/lib/profile-quality";
import { getBrokerMatrix } from "@/lib/store";
import { AlertTriangle, Check, CirclePause, Clock3, Lock } from "lucide-react";
import { getTranslations } from "next-intl/server";

export default async function BrokersPage() {
  const t = await getTranslations();
  const matrix = await getBrokerMatrix();
  const labels = stageLabels(t);
  const profileQualitySummary = summarizeProfileQuality(matrix.map((broker) => broker.profileQuality));

  return (
    <PortalShell active="brokers">
      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("sections.brokerMatrix")}</h3>
            <p>{t("sections.brokerMatrixDesc")}</p>
          </div>
          <div className="stage-grid" aria-label="Stage legend">
            {labels.map(([, label]) => (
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
                <th>{t("table.deepFlow")}</th>
                <th>{t("table.latestSummary")}</th>
                <th>{t("metrics.changes")}</th>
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
                  <td>
                    <div className="stage-grid">
                      {labels.map(([stage, label]) => (
                        <StageDot key={stage} status={broker.stageStatuses[stage]} label={label} translatedStatus={t(`status.${broker.stageStatuses[stage]}`)} />
                      ))}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${broker.deepFlowCoverage.missingStages.length === 0 ? "green" : "yellow"}`}>
                      {broker.deepFlowCoverage.stageCount}/5
                    </span>{" "}
                    <span className="muted">{broker.deepFlowCoverage.summary}</span>
                    <br />
                    <span className={`badge ${broker.deepFlowCoverage.observedStageCount > 0 ? "blue" : ""}`}>
                      {broker.deepFlowCoverage.observedStageCount}/5
                    </span>{" "}
                    <span className={`badge ${deepFlowObservationTone[broker.deepFlowCoverage.observationLevel]}`}>
                      {broker.deepFlowCoverage.observationLevel}
                    </span>{" "}
                    <span className="muted">{broker.deepFlowCoverage.observedSummary}</span>
                    <br />
                    <span className="muted">{broker.deepFlowCoverage.nextAction}</span>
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

      <section className="section">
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
    </PortalShell>
  );
}

const deepFlowObservationTone = {
  "not-started": "",
  "entry-calibrated": "blue",
  "partial-deep": "yellow",
  "deep-covered": "green",
} as const;
