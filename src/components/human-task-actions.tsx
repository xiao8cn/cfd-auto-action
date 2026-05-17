"use client";

import type { AssistedObservationStageTemplate, AssistedObservationTemplate } from "@/lib/assisted-observation-template";
import type { HumanTaskStatus } from "@/lib/types";
import type { HumanTaskReason } from "@/lib/types";
import type { FlowStage } from "@/lib/types";
import { CheckCircle2, ListChecks, MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function HumanTaskActions({
  taskId,
  status,
  reason,
  inboxEvidenceCount = 0,
  template,
}: {
  taskId: string;
  status: HumanTaskStatus;
  reason: HumanTaskReason;
  inboxEvidenceCount?: number;
  template?: AssistedObservationTemplate;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [observationStage, setObservationStage] = useState<FlowStage>("signup");
  const [observationUrl, setObservationUrl] = useState("");
  const [requiredFields, setRequiredFields] = useState("");
  const [fieldHints, setFieldHints] = useState("");
  const [documentsRequested, setDocumentsRequested] = useState("");
  const [pageText, setPageText] = useState("");
  const [manualBlockerReason, setManualBlockerReason] = useState("");
  const [operatorNotes, setOperatorNotes] = useState("");

  async function completeTask(notesOverride?: string) {
    setBusy(true);
    await fetch(`/api/human-tasks/${taskId}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ operator: "local-operator", notes: notesOverride ?? notes }),
    });
    window.location.reload();
  }

  async function completeWithInboxEvidence() {
    const itemLabel = inboxEvidenceCount === 1 ? "item" : "items";
    await completeTask(`Authorized inbox evidence attached (${inboxEvidenceCount} ${itemLabel}); operator confirmed email checkpoint.`);
  }

  async function saveInboxEvidence() {
    setBusy(true);
    await fetch(`/api/human-tasks/${taskId}/inbox-evidence`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        operator: "local-operator",
        subject: emailSubject,
        text: emailBody,
        html: "",
      }),
    });
    window.location.reload();
  }

  async function importInboxEvidence() {
    setBusy(true);
    await fetch(`/api/human-tasks/${taskId}/inbox-evidence/import`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ operator: "local-operator" }),
    });
    window.location.reload();
  }

  async function saveAssistedObservation() {
    setBusy(true);
    await fetch(`/api/human-tasks/${taskId}/assisted-observation`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        operator: "local-operator",
        stage: observationStage,
        url: observationUrl,
        requiredFields: csv(requiredFields),
        fieldHints: csv(fieldHints),
        documentsRequested: csv(documentsRequested),
        pageText,
        manualBlockerReason,
        operatorNotes,
      }),
    });
    window.location.reload();
  }

  function applyTemplateStage(stageTemplate: AssistedObservationStageTemplate) {
    setObservationStage(stageTemplate.stage);
    setRequiredFields(stageTemplate.requiredFieldHints.join(", "));
    setDocumentsRequested(stageTemplate.documentHints.join(", "));
    setManualBlockerReason(stageTemplate.blockerHints.join(", "));
    setOperatorNotes(stageTemplate.operatorGuidance.join(" "));
  }

  if (status !== "open") {
    return null;
  }

  return (
    <div className="task-actions">
      {reason === "email" ? (
        <div className="inbox-evidence-form">
          <input
            className="text-input"
            value={emailSubject}
            onChange={(event) => setEmailSubject(event.target.value)}
            placeholder={t("tasks.emailSubjectPlaceholder")}
          />
          <textarea
            className="note-input"
            value={emailBody}
            onChange={(event) => setEmailBody(event.target.value)}
            placeholder={t("tasks.emailBodyPlaceholder")}
          />
          <button
            className="button compact secondary"
            onClick={saveInboxEvidence}
            disabled={busy || emailSubject.trim().length === 0}
            title={t("tasks.saveInboxEvidence")}
          >
            <MailCheck size={15} />
            {t("tasks.saveInboxEvidence")}
          </button>
          <button
            className="button compact secondary"
            onClick={importInboxEvidence}
            disabled={busy}
            title={t("tasks.importInboxEvidence")}
          >
            <MailCheck size={15} />
            {t("tasks.importInboxEvidence")}
          </button>
          {inboxEvidenceCount > 0 ? (
            <button
              className="button compact"
              onClick={completeWithInboxEvidence}
              disabled={busy}
              title={t("tasks.completeWithInboxEvidence")}
            >
              <MailCheck size={15} />
              {t("tasks.completeWithInboxEvidence")}
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="inbox-evidence-form">
        {template ? (
          <div className="template-box">
            <strong>{t("tasks.observationTemplate")} · {template.brokerName}</strong>
            <p className="muted">{template.safetyNotes.join(" ")}</p>
            <div className="inline-actions">
              {template.stages.slice(0, 4).map((stageTemplate) => (
                <button
                  className="button compact secondary"
                  key={stageTemplate.stage}
                  onClick={() => applyTemplateStage(stageTemplate)}
                  type="button"
                  title={stageTemplate.title}
                >
                  <ListChecks size={15} />
                  {t(`stages.${stageTemplate.stage}`)}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <select
          className="text-input"
          value={observationStage}
          onChange={(event) => setObservationStage(event.target.value as FlowStage)}
        >
          {["signup", "email-verification", "profile", "suitability", "kyc", "poa", "deposit-gate"].map((stage) => (
            <option key={stage} value={stage}>{stage}</option>
          ))}
        </select>
        <input
          className="text-input"
          value={observationUrl}
          onChange={(event) => setObservationUrl(event.target.value)}
          placeholder={t("tasks.observationUrlPlaceholder")}
        />
        <input
          className="text-input"
          value={requiredFields}
          onChange={(event) => setRequiredFields(event.target.value)}
          placeholder={t("tasks.requiredFieldsPlaceholder")}
        />
        <input
          className="text-input"
          value={fieldHints}
          onChange={(event) => setFieldHints(event.target.value)}
          placeholder={t("tasks.fieldHintsPlaceholder")}
        />
        <input
          className="text-input"
          value={documentsRequested}
          onChange={(event) => setDocumentsRequested(event.target.value)}
          placeholder={t("tasks.documentsRequestedPlaceholder")}
        />
        <textarea
          className="note-input"
          value={pageText}
          onChange={(event) => setPageText(event.target.value)}
          placeholder={t("tasks.pageTextObservationPlaceholder")}
        />
        <input
          className="text-input"
          value={manualBlockerReason}
          onChange={(event) => setManualBlockerReason(event.target.value)}
          placeholder={t("tasks.manualBlockerPlaceholder")}
        />
        <textarea
          className="note-input"
          value={operatorNotes}
          onChange={(event) => setOperatorNotes(event.target.value)}
          placeholder={t("tasks.operatorObservationPlaceholder")}
        />
        <button
          className="button compact secondary"
          onClick={saveAssistedObservation}
          disabled={busy || observationUrl.trim().length === 0}
          title={t("tasks.saveAssistedObservation")}
        >
          {t("tasks.saveAssistedObservation")}
        </button>
      </div>
      <textarea
        className="note-input"
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder={t("tasks.notesPlaceholder")}
      />
      <button className="button compact" onClick={() => completeTask()} disabled={busy} title={t("tasks.complete")}>
        <CheckCircle2 size={15} />
        {t("tasks.complete")}
      </button>
    </div>
  );
}

function csv(value: string) {
  const items = value.split(",").map((item) => item.trim()).filter(Boolean);
  return items.length > 0 ? items : undefined;
}
