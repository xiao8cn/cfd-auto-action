"use client";

import type { BrowserSessionStatus } from "@/lib/types";
import { ExternalLink, Save, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function BrowserSessionOpenActions({
  sessionId,
  status,
}: {
  sessionId: string;
  status: BrowserSessionStatus;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [takeoverId, setTakeoverId] = useState<string | undefined>();
  const [message, setMessage] = useState<string | undefined>();

  async function prepareHandoff() {
    setBusy(true);
    try {
      await fetch(`/api/browser-sessions/${sessionId}/open`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "prepare" }),
      });
      window.location.reload();
    } finally {
      setBusy(false);
    }
  }

  async function openPlaywrightHandoff() {
    setBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch(`/api/browser-sessions/${sessionId}/open`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "playwright", headed: true }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error ?? t("browserSessions.openFailed"));
        return;
      }

      setTakeoverId(payload.openResult?.takeoverId);
      setMessage(payload.openResult?.currentUrl ?? t("browserSessions.opened"));
    } finally {
      setBusy(false);
    }
  }

  async function closePlaywrightHandoff() {
    if (!takeoverId) {
      return;
    }

    setBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch(`/api/browser-sessions/${sessionId}/takeovers/${takeoverId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ saveStorageState: true }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error ?? payload.closeResult?.auditMessage ?? t("browserSessions.closeFailed"));
        return;
      }

      setTakeoverId(undefined);
      setMessage(payload.closeResult?.auditMessage ?? t("browserSessions.closed"));
      window.location.reload();
    } finally {
      setBusy(false);
    }
  }

  if (status === "completed" || status === "expired" || status === "failed") {
    return null;
  }

  return (
    <div className="button-row">
      <button className="button compact" onClick={prepareHandoff} disabled={busy}>
        <ExternalLink size={15} />
        {t("browserSessions.prepare")}
      </button>
      <button className="button compact secondary" onClick={openPlaywrightHandoff} disabled={busy || Boolean(takeoverId)}>
        <ExternalLink size={15} />
        {t("browserSessions.open")}
      </button>
      {takeoverId ? (
        <button className="button compact secondary" onClick={closePlaywrightHandoff} disabled={busy}>
          <Save size={15} />
          {t("browserSessions.closeSave")}
        </button>
      ) : null}
      {takeoverId ? (
        <span className="badge blue" title={takeoverId}>
          <X size={12} />
          {t("browserSessions.active")}
        </span>
      ) : null}
      {message ? <span className="muted microcopy">{message}</span> : null}
    </div>
  );
}
