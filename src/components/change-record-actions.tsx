"use client";

import type { ChangeRecordDecision } from "@/lib/types";
import { CheckCircle2, PauseCircle, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function ChangeRecordActions({ changeId }: { changeId: string }) {
  const t = useTranslations();
  const [busy, setBusy] = useState<ChangeRecordDecision | null>(null);

  async function update(decision: ChangeRecordDecision) {
    setBusy(decision);
    await fetch(`/api/changes/${changeId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    window.location.reload();
  }

  return (
    <div className="mini-actions" aria-label={t("changeRecord.actions")}>
      <button className="icon-button" onClick={() => update("accepted")} disabled={busy !== null} title={t("changeRecord.accept")}>
        <CheckCircle2 size={15} />
      </button>
      <button className="icon-button" onClick={() => update("needs-follow-up")} disabled={busy !== null} title={t("changeRecord.followUp")}>
        <PauseCircle size={15} />
      </button>
      <button className="icon-button" onClick={() => update("ignored")} disabled={busy !== null} title={t("changeRecord.ignore")}>
        <XCircle size={15} />
      </button>
    </div>
  );
}
