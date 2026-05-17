import { BrowserSessionOpenActions } from "@/components/browser-session-open-actions";
import { HumanTaskActions } from "@/components/human-task-actions";
import { InboxBatchImportActions } from "@/components/inbox-batch-import-actions";
import { PortalShell } from "@/components/portal-shell";
import { statusTone } from "@/components/portal-ui";
import { ResumeCheckpointActions } from "@/components/resume-checkpoint-actions";
import { getAssistedObservationTemplate } from "@/lib/assisted-observation-template";
import { listBrowserSessions, listHumanTasks, listResumeCheckpoints } from "@/lib/store";
import { getTranslations } from "next-intl/server";

export default async function TasksPage() {
  const t = await getTranslations();
  const [humanTasks, browserSessions, resumeCheckpoints] = await Promise.all([
    listHumanTasks(),
    listBrowserSessions(),
    listResumeCheckpoints(),
  ]);
  const sessionsByTaskId = new Map(browserSessions.map((session) => [session.humanTaskId, session]));

  return (
    <PortalShell active="tasks">
      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("sections.humanTasks")}</h3>
            <p>{t("sections.humanTasksDesc")}</p>
          </div>
          <InboxBatchImportActions />
        </div>
        <div className="task-list">
          {humanTasks.map((task) => (
            <article className="task" key={task.id}>
              <h4>
                {task.brokerName} <span className="badge yellow">{t(`taskReason.${task.reason}`)}</span>{" "}
                <span className={`badge ${statusTone[task.status]}`}>{t(`taskStatus.${task.status}`)}</span>
              </h4>
              <p>{task.instructions}</p>
              <p className="mono">{task.browserSessionRef}</p>
              {task.auditTrail.length > 0 ? <p>{task.auditTrail.at(-1)}</p> : null}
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
              {sessionsByTaskId.get(task.id) ? (
                <div className="session-box">
                  <strong>{t("browserSessions.handoff")}</strong>
                  <p className="mono">{sessionsByTaskId.get(task.id)?.handoffUrl}</p>
                  <p className="mono">{sessionsByTaskId.get(task.id)?.storageStatePath}</p>
                  <p>{sessionsByTaskId.get(task.id)?.takeoverInstructions}</p>
                  <span className={`badge ${statusTone[sessionsByTaskId.get(task.id)?.status ?? ""]}`}>
                    {sessionsByTaskId.get(task.id)?.status}
                  </span>
                  {sessionsByTaskId.get(task.id) ? (
                    <BrowserSessionOpenActions
                      sessionId={sessionsByTaskId.get(task.id)!.id}
                      status={sessionsByTaskId.get(task.id)!.status}
                      humanTaskId={task.id}
                    />
                  ) : null}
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
          {humanTasks.length === 0 ? <p className="muted">{t("errors.taskNotFound")}</p> : null}
          {resumeCheckpoints.length > 0 ? (
            <>
              <h4>{t("sections.resumeCheckpoints")}</h4>
              {resumeCheckpoints.slice(0, 8).map((checkpoint) => (
                <article className="task" key={checkpoint.id}>
                  <h4>
                    {checkpoint.brokerName} <span className={`badge ${statusTone[checkpoint.status]}`}>{t(`resumeStatus.${checkpoint.status}`)}</span>
                  </h4>
                  <p className="mono">{checkpoint.id}</p>
                  <p>{checkpoint.auditTrail.at(-1)}</p>
                  <ResumeCheckpointActions checkpointId={checkpoint.id} status={checkpoint.status} />
                </article>
              ))}
            </>
          ) : null}
        </div>
      </section>
    </PortalShell>
  );
}
