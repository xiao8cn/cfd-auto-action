import { BusinessDiffActions } from "@/components/business-diff-actions";
import { BusinessDiffEvidenceLinks } from "@/components/business-diff-evidence-links";
import { VisualDiffActions } from "@/components/visual-diff-actions";
import { getAssistedObservationTemplate } from "@/lib/assisted-observation-template";
import { summarizeBusinessProfile, type BusinessProfileStageSummary } from "@/lib/business-profile";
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
  const businessSummary = summarizeBusinessProfile(profile.businessSnapshots);
  const observationTemplate = getAssistedObservationTemplate({
    brokerId: profile.broker.id,
    brokerName: profile.broker.name,
  });
  const deepFlowCoverage = profile.deepFlowCoverage;
  const summaryLabels = {
    requiredFields: t("businessProfile.requiredFields"),
    documentsRequested: t("businessProfile.documentsRequested"),
    accountTypes: t("businessProfile.accountTypes"),
    suitabilityQuestions: t("businessProfile.suitabilityQuestions"),
    countryRestrictions: t("businessProfile.countryRestrictions"),
    depositGateState: t("businessProfile.depositGateState"),
  };
  const observationPlanLabels = {
    fieldHints: t("businessProfile.fieldHints"),
    documentHints: t("businessProfile.documentHints"),
    blockerHints: t("businessProfile.blockerHints"),
    operatorGuidance: t("businessProfile.operatorGuidance"),
  };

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
        <Metric label={t("sections.deepFlowEvidence")} value={profile.deepFlowEvidence.length} />
        <Metric label={t("metrics.humanTasks")} value={profile.openHumanTasks.length} />
      </section>

      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("table.deepFlow")}</h3>
            <p>{deepFlowCoverage.nextAction}</p>
          </div>
          <span className={`badge ${deepFlowObservationTone[deepFlowCoverage.observationLevel]}`}>
            {deepFlowCoverage.observationLevel}
          </span>
        </div>
        <div className="quality-summary" aria-label="Deep flow coverage">
          <Metric label={t("sections.assistedObservationPlan")} value={`${deepFlowCoverage.stageCount}/5`} />
          <Metric label={t("sections.deepFlowEvidence")} value={`${deepFlowCoverage.observedStageCount}/5`} />
          <Metric label={t("businessProfile.nextStage")} value={deepFlowCoverage.nextStage ? t(`stages.${deepFlowCoverage.nextStage}`) : "-"} />
          <Metric label={t("businessProfile.historicalComparison")} value={deepFlowCoverage.historicallyComparable ? t("businessProfile.ready") : t("businessProfile.notReady")} />
        </div>
        <p className="muted">{deepFlowCoverage.summary}</p>
        <p className="muted">{deepFlowCoverage.observedSummary}</p>
      </section>

      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("sections.assistedObservationPlan")}</h3>
            <p>{t("businessProfile.assistedObservationPlanDesc")}</p>
          </div>
          <span className="badge blue">{observationTemplate.stages.length}</span>
        </div>
        <div className="change-list">
          {observationTemplate.stages.map((stage) => (
            <article className="change" key={stage.stage}>
              <h4>
                {t(`stages.${stage.stage}`)} <span className="badge">{stage.title}</span>
              </h4>
              <ObservationPlanRows
                requiredFieldHints={stage.requiredFieldHints}
                documentHints={stage.documentHints}
                blockerHints={stage.blockerHints}
                operatorGuidance={stage.operatorGuidance}
                labels={observationPlanLabels}
              />
            </article>
          ))}
        </div>
        <div className="inline-actions">
          {observationTemplate.safetyNotes.map((note) => (
            <span className="badge" key={note}>{note}</span>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("businessProfile.currentRequirements")}</h3>
            <p>{t("businessProfile.currentRequirementsDesc")}</p>
          </div>
          <span className="badge blue">{businessSummary.length}</span>
        </div>
        <div className="change-list">
          {businessSummary.map((summary) => (
            <article className="change" key={`${summary.stage}-${summary.updatedAt}`}>
              <h4>
                {t(`stages.${summary.stage}`)} <span className="badge">{summary.sensitivity}</span>
              </h4>
              <BusinessSummaryRows summary={summary} labels={summaryLabels} />
            </article>
          ))}
          {businessSummary.length === 0 ? <p className="muted">{t("businessProfile.noCurrentRequirements")}</p> : null}
        </div>
      </section>

      <section className="section">
        <div className="section-header">
          <h3>{t("sections.deepFlowEvidence")}</h3>
          <span className="badge blue">{profile.deepFlowEvidence.length}</span>
        </div>
        <div className="change-list">
          {profile.deepFlowEvidence.map((evidence) => (
            <article className="change" key={`${evidence.stage}-${evidence.stepId}`}>
              <h4>
                {t(`stages.${evidence.stage}`)} <span className={`badge ${evidence.sensitive ? "red" : "green"}`}>{evidence.status}</span>
              </h4>
              <p className="mono">{evidence.url}</p>
              <p className="muted">{evidence.observedAt} · {evidence.runId}</p>
              <div className="inline-actions">
                {evidence.labels.map((label) => (
                  <span className="badge" key={label}>{label}</span>
                ))}
              </div>
              <BusinessDiffEvidenceLinks diff={evidence} label={t("businessDiff.openEvidenceArtifact")} />
            </article>
          ))}
          {profile.deepFlowEvidence.length === 0 ? <p className="muted">No observed deep-flow evidence yet.</p> : null}
        </div>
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
              <BusinessDiffEvidenceLinks diff={diff} label={t("businessDiff.openEvidenceArtifact")} />
              <BusinessDiffActions diffId={diff.id} />
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

const deepFlowObservationTone = {
  "not-started": "",
  "entry-calibrated": "blue",
  "partial-deep": "yellow",
  "deep-covered": "green",
} as const;

function ObservationPlanRows({
  requiredFieldHints,
  documentHints,
  blockerHints,
  operatorGuidance,
  labels,
}: {
  requiredFieldHints: string[];
  documentHints: string[];
  blockerHints: string[];
  operatorGuidance: string[];
  labels: {
    fieldHints: string;
    documentHints: string;
    blockerHints: string;
    operatorGuidance: string;
  };
}) {
  return (
    <div className="evidence-list">
      <SummaryRow label={labels.fieldHints} values={requiredFieldHints} />
      <SummaryRow label={labels.documentHints} values={documentHints} />
      <SummaryRow label={labels.blockerHints} values={blockerHints} />
      <SummaryRow label={labels.operatorGuidance} values={operatorGuidance} />
    </div>
  );
}

function BusinessSummaryRows({
  summary,
  labels,
}: {
  summary: BusinessProfileStageSummary;
  labels: {
    requiredFields: string;
    documentsRequested: string;
    accountTypes: string;
    suitabilityQuestions: string;
    countryRestrictions: string;
    depositGateState: string;
  };
}) {
  return (
    <div className="evidence-list">
      <SummaryRow label={labels.requiredFields} values={summary.requiredFields} />
      <SummaryRow label={labels.documentsRequested} values={summary.documentsRequested} />
      <SummaryRow label={labels.accountTypes} values={summary.accountTypeOptions} />
      <SummaryRow label={labels.suitabilityQuestions} values={summary.suitabilityQuestions} />
      <SummaryRow label={labels.countryRestrictions} values={summary.countryRestrictions} />
      {summary.depositGateState ? (
        <p>
          <strong>{labels.depositGateState}</strong>: {summary.depositGateState}
        </p>
      ) : null}
      {summary.manualBlockerReason ? <p>{summary.manualBlockerReason}</p> : null}
    </div>
  );
}

function SummaryRow({ label, values }: { label: string; values?: string[] }) {
  if (!values || values.length === 0) {
    return null;
  }

  return (
    <p>
      <strong>{label}</strong>: {values.join(", ")}
    </p>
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
