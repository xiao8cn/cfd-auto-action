"use client";

import type { BusinessDiffDecision } from "@/lib/types";
import { CheckCircle2, PauseCircle, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function BusinessDiffActions({ diffId }: { diffId: string }) {
  const t = useTranslations();
  const [busy, setBusy] = useState<BusinessDiffDecision | null>(null);

  async function update(decision: BusinessDiffDecision) {
    setBusy(decision);
    await fetch(`/api/business-diffs/${diffId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    window.location.reload();
  }

  return (
    <div className="mini-actions" aria-label={t("businessDiff.actions")}>
      <button className="icon-button" onClick={() => update("accepted")} disabled={busy !== null} title={t("businessDiff.accept")}>
        <CheckCircle2 size={15} />
      </button>
      <button className="icon-button" onClick={() => update("needs-follow-up")} disabled={busy !== null} title={t("businessDiff.followUp")}>
        <PauseCircle size={15} />
      </button>
      <button className="icon-button" onClick={() => update("ignored")} disabled={busy !== null} title={t("businessDiff.ignore")}>
        <XCircle size={15} />
      </button>
    </div>
  );
}
