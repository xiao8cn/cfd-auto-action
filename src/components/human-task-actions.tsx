"use client";

import type { HumanTaskStatus } from "@/lib/types";
import { CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function HumanTaskActions({
  taskId,
  status,
}: {
  taskId: string;
  status: HumanTaskStatus;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState("");

  async function completeTask() {
    setBusy(true);
    await fetch(`/api/human-tasks/${taskId}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ operator: "local-operator", notes }),
    });
    window.location.reload();
  }

  if (status !== "open") {
    return null;
  }

  return (
    <div className="task-actions">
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
