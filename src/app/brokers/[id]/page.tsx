import { BusinessDiffActions } from "@/components/business-diff-actions";
import { VisualDiffActions } from "@/components/visual-diff-actions";
import { getBrokerBusinessProfile } from "@/lib/store";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function BrokerBusinessProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations();
  const profile = await getBrokerBusinessProfile(id);

  if (!profile) {
    notFound();
  }

  return (
    <main className="main standalone">
      <div className="topbar">
        <div>
          <p className="eyebrow">{t("sections.brokerBusinessProfile")}</p>
          <h2>{profile.broker.name}</h2>
          <p>{profile.broker.auditNotes}</p>
        </div>
        <Link className="button" href="/">{t("nav.dashboard")}</Link>
      </div>

      <section className="grid metrics" aria-label="Broker business metrics">
        <Metric label={t("table.lastRun")} value={profile.latestRun?.status ?? t("status.notRun")} />
        <Metric label={t("sections.businessSnapshots")} value={profile.businessSnapshots.length} />
        <Metric label={t("sections.businessDiffs")} value={profile.businessDiffs.length} />
        <Metric label={t("sections.screenshotDiffs")} value={profile.visualDiffs.length} />
        <Metric label={t("metrics.humanTasks")} value={profile.openHumanTasks.length} />
      </section>

      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("sections.screenshotDiffs")}</h3>
            <p>{t("sections.screenshotDiffsDesc")}</p>
          </div>
          <span className="badge blue">{profile.visualDiffs.length}</span>
        </div>
        <div className="change-list">
          {profile.visualDiffs.map((diff) => (
            <article className="change" key={diff.artifact.id}>
              <h4>
                {diff.stage} <span className={`badge ${diff.artifact.privacy === "sensitive-raw" ? "red" : "green"}`}>{t(`artifactPrivacy.${diff.artifact.privacy}`)}</span>{" "}
                {diff.change ? <span className="badge yellow">{diff.change.severity}</span> : null}
                {diff.reviewDecision ? (
                  <span className={`badge ${decisionTone(diff.reviewDecision.decision)}`}>
                    {t(`visualReviewDecision.${diff.reviewDecision.decision}`)}
                  </span>
                ) : null}
              </h4>
              <p>{diff.change?.summary ?? diff.artifact.id}</p>
              <p className="mono">
                {t("screenshotDiff.baseline")}: {diff.baselineRunId ?? "-"} · {t("screenshotDiff.current")}: {diff.currentRunId ?? "-"}
              </p>
              <a className="artifact-link" href={`/api/artifacts/${diff.artifact.id}`} target="_blank">
                {t("screenshotDiff.open")}
              </a>
              <VisualDiffActions artifactId={diff.artifact.id} />
            </article>
          ))}
          {profile.visualDiffs.length === 0 ? <p className="muted">{t("screenshotDiff.empty")}</p> : null}
        </div>
      </section>

      <section className="section">
        <div className="section-header">
          <h3>{t("sections.businessSnapshots")}</h3>
          {profile.latestRun ? <Link className="artifact-link" href={`/runs/${profile.latestRun.id}`}>{t("batches.openRun")}</Link> : null}
        </div>
        <div className="change-list">
          {profile.businessSnapshots.map((snapshot) => (
            <article className="change" key={snapshot.id}>
              <h4>
                {snapshot.stage} <span className="badge">{snapshot.sensitivity}</span>
              </h4>
              <pre>{JSON.stringify(snapshot.snapshotJson, null, 2)}</pre>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-header">
          <h3>{t("sections.businessDiffs")}</h3>
          <span className="badge blue">{profile.businessDiffs.length}</span>
        </div>
        <div className="change-list">
          {profile.businessDiffs.map((diff) => (
            <article className="change" key={diff.id}>
              <h4>
                {diff.title} <span className="badge yellow">{diff.severity}</span>
              </h4>
              <p>{diff.summary}</p>
              <BusinessDiffActions diffId={diff.id} />
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="metric">
      <span className="label">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function decisionTone(decision: string) {
  if (decision === "accepted") {
    return "green";
  }
  if (decision === "needs-follow-up") {
    return "yellow";
  }
  if (decision === "ignored") {
    return "";
  }
  return "blue";
}
