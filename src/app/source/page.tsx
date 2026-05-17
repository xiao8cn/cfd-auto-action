import { PortalShell } from "@/components/portal-shell";
import { statusTone } from "@/components/portal-ui";
import { TargetAuditActions } from "@/components/target-audit-actions";
import { getBrokerMatrix, getOperationalSummary } from "@/lib/store";
import { getTranslations } from "next-intl/server";

export default async function SourcePage() {
  const t = await getTranslations();
  const [summary, matrix] = await Promise.all([
    getOperationalSummary(),
    getBrokerMatrix(),
  ]);

  return (
    <PortalShell active="source">
      <section className="section">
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
    </PortalShell>
  );
}
