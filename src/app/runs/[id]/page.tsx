import { BrowserSessionOpenActions } from "@/components/browser-session-open-actions";
import { BusinessDiffActions } from "@/components/business-diff-actions";
import { BusinessDiffEvidenceLinks } from "@/components/business-diff-evidence-links";
import { HumanTaskActions } from "@/components/human-task-actions";
import { ResumeCheckpointActions } from "@/components/resume-checkpoint-actions";
import { VisualDiffActions } from "@/components/visual-diff-actions";
import { getAssistedObservationTemplate } from "@/lib/assisted-observation-template";
import { getRunDetail } from "@/lib/store";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function RunDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations();
  const detail = await getRunDetail(id);

  if (!detail) {
    notFound();
  }

  return (
    <main className="main standalone">
      <div className="topbar">
        <div>
          <p className="eyebrow">{detail.run.brokerName}</p>
          <h2>{t("sections.runDetail")}</h2>
          <p>{detail.run.summary}</p>
        </div>
        <Link className="button" href="/">{t("nav.dashboard")}</Link>
      </div>

      <section className="section">
        <div className="section-header">
          <h3>{t("sections.latestRun")}</h3>
          <span className="badge blue">{detail.run.status}</span>
        </div>
        <div className="timeline">
          {detail.steps.map((step) => (
            <article className="timeline-item" key={step.id}>
              <div>
                <span className="badge">{step.status}</span>
                <p className="mono">{step.stage}</p>
              </div>
              <div>
                <h4>{step.url}</h4>
                <p>{step.notes}</p>
                {deepFlowLabels(step.detectedLabels).length > 0 ? (
                  <div className="inline-actions">
                    {deepFlowLabels(step.detectedLabels).map((label) => (
                      <span className="badge blue" key={label}>{label}</span>
                    ))}
                  </div>
                ) : null}
              </div>
              <span className={`badge ${step.sensitive ? "red" : "green"}`}>
                {step.sensitive ? t("privacy.sensitive") : t("privacy.capturable")}
              </span>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("sections.screenshotDiffs")}</h3>
            <p>{t("sections.screenshotDiffsDesc")}</p>
          </div>
          <span className="badge blue">{detail.visualDiffs.length}</span>
        </div>
        <div className="change-list">
          {detail.visualDiffs.map((diff) => (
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
          {detail.visualDiffs.length === 0 ? <p className="muted">{t("screenshotDiff.empty")}</p> : null}
        </div>
      </section>

      <section className="section">
        <div className="section-header">
          <h3>{t("sections.businessSnapshots")}</h3>
          <span className="badge blue">{detail.businessSnapshots.length}</span>
        </div>
        <div className="change-list">
          {detail.businessSnapshots.map((snapshot) => (
            <article className="change" key={snapshot.id}>
              <h4>
                {snapshot.stage} <span className="badge">{snapshot.sensitivity}</span>
              </h4>
              <p className="mono">{snapshot.comparableHash.slice(0, 16)}</p>
              <pre>{JSON.stringify(snapshot.snapshotJson, null, 2)}</pre>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-header">
          <h3>{t("sections.artifacts")}</h3>
          <span className="badge blue">{detail.artifacts.length}</span>
        </div>
        <div className="change-list">
          {detail.artifacts.map((artifact) => (
            <article className="change" key={artifact.id}>
              <h4>
                {t(`artifactKind.${artifact.kind}`)} <span className={`badge ${artifact.privacy === "sensitive-raw" ? "red" : "green"}`}>{t(`artifactPrivacy.${artifact.privacy}`)}</span>
              </h4>
              <p className="mono">{artifact.stepId}</p>
              <p className="mono">{artifact.id}</p>
              {artifact.skippedReason ? <p>{artifact.skippedReason}</p> : null}
              {artifact.uri ? (
                <a className="artifact-link" href={`/api/artifacts/${artifact.id}`} target="_blank">
                  {t("artifacts.open")}
                </a>
              ) : null}
            </article>
          ))}
          {detail.artifacts.length === 0 ? <p className="muted">{t("artifacts.empty")}</p> : null}
        </div>
      </section>

      <section className="section">
        <div className="section-header">
          <h3>{t("sections.browserSessions")}</h3>
          <span className="badge blue">{detail.browserSessions.length}</span>
        </div>
        <div className="task-list">
          {detail.browserSessions.map((session) => (
            <article className="task" key={session.id}>
              <h4>
                {session.brokerName} <span className="badge yellow">{session.status}</span>
              </h4>
              <p className="mono">{session.id}</p>
              <p className="mono">{session.handoffUrl}</p>
              <p className="mono">{session.storageStatePath}</p>
              <p>{session.takeoverInstructions}</p>
              <p className="muted">
                {session.pausedStage} · {session.expiresAt}
              </p>
              <BrowserSessionOpenActions sessionId={session.id} status={session.status} humanTaskId={session.humanTaskId} />
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-header">
          <h3>{t("sections.humanTasks")}</h3>
          <span className="badge blue">{detail.humanTasks.length}</span>
        </div>
        <div className="task-list">
          {detail.humanTasks.map((task) => (
            <article className="task" key={task.id}>
              <h4>
                {task.reason} <span className="badge yellow">{task.status}</span>
              </h4>
              <p>{task.instructions}</p>
              <p className="mono">{task.browserSessionRef}</p>
              {task.assistedObservations.length > 0 ? (
                <div className="evidence-list">
                  <strong>{t("tasks.assistedObservations")}</strong>
                  {task.assistedObservations.map((observation) => (
                    <div className="evidence-item" key={observation.id}>
                      <p className="mono">{observation.stage} · {observation.url}</p>
                      <pre>{JSON.stringify(observation.snapshotJson, null, 2)}</pre>
                      <span className="badge">{observation.sensitivity}</span>
                    </div>
                  ))}
                </div>
              ) : null}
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
        </div>
      </section>

      <section className="section">
        <div className="section-header">
          <h3>{t("sections.businessDiffs")}</h3>
          <span className="badge blue">{detail.businessDiffs.length}</span>
        </div>
        <div className="change-list">
          {detail.businessDiffs.map((diff) => (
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

      <section className="section">
        <div className="section-header">
          <h3>{t("sections.resumeCheckpoints")}</h3>
          <span className="badge blue">{detail.resumeCheckpoints.length}</span>
        </div>
        <div className="task-list">
          {detail.resumeCheckpoints.map((checkpoint) => (
            <article className="task" key={checkpoint.id}>
              <h4>{checkpoint.status}</h4>
              <p className="mono">{checkpoint.id}</p>
              <p>{checkpoint.auditTrail.at(-1)}</p>
              <ResumeCheckpointActions checkpointId={checkpoint.id} status={checkpoint.status} />
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

function deepFlowLabels(labels: string[]) {
  return labels.filter((label) =>
    label.startsWith("broker-stage:")
    || label.startsWith("deep-flow-stage:")
    || label.startsWith("deep-flow-hint:")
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
