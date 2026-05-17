"use client";

import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function InboxBatchImportActions() {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [sourcePath, setSourcePath] = useState("");

  async function importOpenEmailTasks() {
    setBusy(true);
    await fetch("/api/test-inbox/import-open-email-tasks", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-otacation-operator": "local-operator",
        "x-otacation-role": "operator",
      },
      body: JSON.stringify(sourcePath.trim() ? { sourcePath } : {}),
    });
    window.location.reload();
  }

  return (
    <div className="inline-actions">
      <input
        className="text-input"
        value={sourcePath}
        onChange={(event) => setSourcePath(event.target.value)}
        placeholder={t("tasks.inboxSourcePathPlaceholder")}
      />
      <button className="button compact secondary" onClick={importOpenEmailTasks} disabled={busy}>
        <MailCheck size={15} />
        {t("tasks.importOpenEmailTasks")}
      </button>
    </div>
  );
}
