"use client";

import type { TargetAuditStatus } from "@/lib/types";
import { CheckCircle2, PauseCircle, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function TargetAuditActions({
  brokerId,
  enabled,
}: {
  brokerId: string;
  enabled: boolean;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState<TargetAuditStatus | "disabled" | null>(null);

  async function patchTarget(body: { auditStatus?: TargetAuditStatus; enabled?: boolean }) {
    setBusy(body.enabled === false ? "disabled" : body.auditStatus ?? null);
    await fetch(`/api/brokers/${brokerId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    window.location.reload();
  }

  return (
    <div className="mini-actions" aria-label={t("audit.actionsLabel")}>
      <button
        className="icon-button"
        onClick={() => patchTarget({ auditStatus: "confirmed", enabled: true })}
        disabled={busy !== null}
        title={t("audit.confirm")}
      >
        <CheckCircle2 size={15} />
      </button>
      <button
        className="icon-button"
        onClick={() => patchTarget({ auditStatus: "needs-review" })}
        disabled={busy !== null}
        title={t("audit.needsReview")}
      >
        <PauseCircle size={15} />
      </button>
      <button
        className="icon-button"
        onClick={() => patchTarget({ enabled: !enabled })}
        disabled={busy !== null}
        title={enabled ? t("audit.disable") : t("audit.enable")}
      >
        <XCircle size={15} />
      </button>
    </div>
  );
}
