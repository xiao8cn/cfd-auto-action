import { BusinessDiffActions } from "@/components/business-diff-actions";
import { BusinessDiffEvidenceLinks } from "@/components/business-diff-evidence-links";
import { listBusinessDiffs } from "@/lib/store";
import type { BusinessDiffCategory, BusinessDiffDecision, ChangeSeverity, FlowStage } from "@/lib/types";
import { getTranslations } from "next-intl/server";
import Link from "next/link";

const severities: ChangeSeverity[] = ["high", "medium", "low"];
const decisions: BusinessDiffDecision[] = ["new", "needs-follow-up", "accepted", "ignored"];
const stages: FlowStage[] = ["source-monitor", "official-site", "signup", "email-verification", "profile", "suitability", "kyc", "poa", "deposit-gate"];
const categories: BusinessDiffCategory[] = [
  "signup-fields",
  "email-verification",
  "profile",
  "suitability",
  "kyc",
  "poa",
  "deposit-gate",
  "country-restriction",
  "regulator-source",
];

const statusTone: Record<string, string> = {
  high: "red",
  medium: "yellow",
  low: "blue",
  new: "blue",
  accepted: "green",
  ignored: "",
  "needs-follow-up": "yellow",
};

type BusinessDiffSearchParams = {
  severity?: string | string[];
  decision?: string | string[];
  stage?: string | string[];
  category?: string | string[];
};

export default async function BusinessDiffsPage({
  searchParams,
}: {
  searchParams: Promise<BusinessDiffSearchParams>;
}) {
  const t = await getTranslations();
  const params = await searchParams;
  const filters = {
    severity: pick(params.severity, severities),
    decision: pick(params.decision, decisions),
    stage: pick(params.stage, stages),
    category: pick(params.category, categories),
  };
  const businessDiffs = await listBusinessDiffs();
  const filteredDiffs = businessDiffs.filter((diff) =>
    (!filters.severity || diff.severity === filters.severity) &&
    (!filters.decision || diff.decision === filters.decision) &&
    (!filters.stage || diff.stage === filters.stage) &&
    (!filters.category || diff.category === filters.category)
  );

  return (
    <main className="main standalone">
      <div className="topbar">
        <div>
          <p className="eyebrow">{t("nav.analysis")}</p>
          <h2>{t("sections.businessDiffs")}</h2>
          <p>{t("sections.businessDiffsDesc")}</p>
        </div>
        <Link className="button" href="/">{t("nav.dashboard")}</Link>
      </div>

      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("businessDiff.filters")}</h3>
            <p>{t("businessDiff.filterDesc")}</p>
          </div>
          <span className="badge blue">
            {t("businessDiff.showing", { filtered: filteredDiffs.length, total: businessDiffs.length })}
          </span>
        </div>
        <form className="stage-grid" action="/business-diffs">
          <select className="text-input" name="severity" defaultValue={filters.severity ?? ""} aria-label={t("businessDiff.severityFilter")}>
            <option value="">{t("businessDiff.allSeverities")}</option>
            {severities.map((severity) => (
              <option key={severity} value={severity}>{t(`severity.${severity}`)}</option>
            ))}
          </select>
          <select className="text-input" name="decision" defaultValue={filters.decision ?? ""} aria-label={t("businessDiff.decisionFilter")}>
            <option value="">{t("businessDiff.allDecisions")}</option>
            {decisions.map((decision) => (
              <option key={decision} value={decision}>{t(`businessDecision.${decision}`)}</option>
            ))}
          </select>
          <select className="text-input" name="stage" defaultValue={filters.stage ?? ""} aria-label={t("businessDiff.stageFilter")}>
            <option value="">{t("businessDiff.allStages")}</option>
            {stages.map((stage) => (
              <option key={stage} value={stage}>{t(`stages.${stage}`)}</option>
            ))}
          </select>
          <select className="text-input" name="category" defaultValue={filters.category ?? ""} aria-label={t("businessDiff.categoryFilter")}>
            <option value="">{t("businessDiff.allCategories")}</option>
            {categories.map((category) => (
              <option key={category} value={category}>{t(`businessDiffCategory.${category}`)}</option>
            ))}
          </select>
          <button className="button compact" type="submit">{t("businessDiff.applyFilters")}</button>
          <Link className="button compact secondary" href="/business-diffs">{t("businessDiff.clearFilters")}</Link>
        </form>
      </section>

      <section className="section">
        <div className="section-header">
          <h3>{t("businessDiff.filteredChanges")}</h3>
          <span className="badge blue">{filteredDiffs.length}</span>
        </div>
        <div className="change-list">
          {filteredDiffs.map((diff) => (
            <article className="change" key={diff.id}>
              <h4>
                {diff.brokerName} <span className={`badge ${statusTone[diff.severity]}`}>{t(`severity.${diff.severity}`)}</span>{" "}
                <span className={`badge ${statusTone[diff.decision]}`}>{t(`businessDecision.${diff.decision}`)}</span>{" "}
                <span className="badge blue">{t(`stages.${diff.stage}`)}</span>
              </h4>
              <p><strong>{diff.title}</strong>: {diff.summary}</p>
              <p className="mono">
                {t(`businessDiffCategory.${diff.category}`)} · {t("businessDiff.currentRun")}: {diff.currentRunId}
                {diff.baselineRunId ? ` · ${t("businessDiff.baselineRun")}: ${diff.baselineRunId}` : ""}
              </p>
              <div className="inline-actions">
                <Link className="artifact-link" href={`/brokers/${diff.brokerId}`}>{t("businessDiff.openBrokerProfile")}</Link>
                <Link className="artifact-link" href={`/runs/${diff.currentRunId}`}>{t("businessDiff.openRun")}</Link>
              </div>
              <BusinessDiffEvidenceLinks diff={diff} label={t("businessDiff.openEvidenceArtifact")} />
              <details>
                <summary>{t("businessDiff.afterSnapshot")}</summary>
                <pre>{JSON.stringify(diff.afterJson, null, 2)}</pre>
              </details>
              {diff.beforeJson ? (
                <details>
                  <summary>{t("businessDiff.beforeSnapshot")}</summary>
                  <pre>{JSON.stringify(diff.beforeJson, null, 2)}</pre>
                </details>
              ) : null}
              <BusinessDiffActions diffId={diff.id} />
            </article>
          ))}
          {filteredDiffs.length === 0 ? <p className="muted">{t("businessDiff.empty")}</p> : null}
        </div>
      </section>
    </main>
  );
}

function pick<const T extends string>(value: string | string[] | undefined, allowed: readonly T[]): T | undefined {
  const item = Array.isArray(value) ? value[0] : value;
  return allowed.includes(item as T) ? (item as T) : undefined;
}
