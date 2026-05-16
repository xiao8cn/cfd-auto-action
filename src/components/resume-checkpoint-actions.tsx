"use client";

import type { ResumeCheckpointStatus } from "@/lib/types";
import { RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function ResumeCheckpointActions({
  checkpointId,
  status,
}: {
  checkpointId: string;
  status: ResumeCheckpointStatus;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);

  async function resume() {
    setBusy(true);
    await fetch(`/api/resume-checkpoints/${checkpointId}/run`, { method: "POST" });
    window.location.reload();
  }

  if (status !== "pending") {
    return null;
  }

  return (
    <button className="button compact" onClick={resume} disabled={busy}>
      <RotateCw size={15} />
      {t("resume.run")}
    </button>
  );
}
