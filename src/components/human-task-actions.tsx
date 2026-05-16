"use client";

import type { HumanTaskStatus } from "@/lib/types";
import type { HumanTaskReason } from "@/lib/types";
import { CheckCircle2, MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function HumanTaskActions({
  taskId,
  status,
  reason,
}: {
  taskId: string;
  status: HumanTaskStatus;
  reason: HumanTaskReason;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");

  async function completeTask() {
    setBusy(true);
    await fetch(`/api/human-tasks/${taskId}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ operator: "local-operator", notes }),
    });
    window.location.reload();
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
        </div>
      ) : null}
      <textarea
        className="note-input"
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder={t("tasks.notesPlaceholder")}
      />
      <button className="button compact" onClick={completeTask} disabled={busy} title={t("tasks.complete")}>
        <CheckCircle2 size={15} />
        {t("tasks.complete")}
      </button>
    </div>
  );
}
