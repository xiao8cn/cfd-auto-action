import { Metric } from "@/components/portal-ui";
import { PortalShell } from "@/components/portal-shell";
import { createAnalysisInsights } from "@/lib/analysis-insights";
import { getAutomationReport, getBrokerMatrix, listBusinessDiffs, listHumanTasks } from "@/lib/store";
import { AlertTriangle, Globe2, ListChecks } from "lucide-react";
import { getTranslations } from "next-intl/server";

export default async function AnalysisPage() {
  const t = await getTranslations();
  const [matrix, businessDiffs, humanTasks, report] = await Promise.all([
    getBrokerMatrix(),
    listBusinessDiffs(),
    listHumanTasks(),
    getAutomationReport(),
  ]);
  const analysisInsights = createAnalysisInsights({
    generatedAt: report.generatedAt,
    matrix,
    businessDiffs,
    humanTasks,
  });

  return (
    <PortalShell active="analysis">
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
          <Metric icon={<ListChecks size={15} />} label={t("analysis.riskyStages")} value={analysisInsights.stageRisks.length} />
        </div>
        <div className="change-list">
          {analysisInsights.priorityQueue.slice(0, 8).map((item, index) => (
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
    </PortalShell>
  );
}
