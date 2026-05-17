import { ChangeRecordActions } from "@/components/change-record-actions";
import { PortalShell } from "@/components/portal-shell";
import { statusTone } from "@/components/portal-ui";
import { listChanges } from "@/lib/store";
import { getTranslations } from "next-intl/server";

export default async function ChangesPage() {
  const t = await getTranslations();
  const changes = await listChanges();

  return (
    <PortalShell active="changes">
      <section className="section">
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
    </PortalShell>
  );
}
