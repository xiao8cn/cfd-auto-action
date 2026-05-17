"use client";

import type { BrowserSessionObservationDraft, BrowserSessionStatus } from "@/lib/types";
import { ExternalLink, Save, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function BrowserSessionOpenActions({
  sessionId,
  status,
  humanTaskId,
}: {
  sessionId: string;
  status: BrowserSessionStatus;
  humanTaskId?: string;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [takeoverId, setTakeoverId] = useState<string | undefined>();
  const [message, setMessage] = useState<string | undefined>();
  const [observationDraft, setObservationDraft] = useState<BrowserSessionObservationDraft | undefined>();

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
      setObservationDraft(payload.closeResult?.observationDraft);
      setMessage(payload.closeResult?.auditMessage ?? t("browserSessions.closed"));
      if (!payload.closeResult?.observationDraft) {
        window.location.reload();
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveDraftObservation() {
    if (!humanTaskId || !observationDraft) {
      return;
    }

    setBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch(`/api/human-tasks/${humanTaskId}/assisted-observation`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          operator: "local-operator",
          stage: observationDraft.suggestedStage ?? "signup",
          url: observationDraft.currentUrl,
          requiredFields: observationDraft.snapshotJson.requiredFields,
          optionalFields: observationDraft.snapshotJson.optionalFields,
          documentsRequested: observationDraft.snapshotJson.documentsRequested,
          countryRestrictions: observationDraft.snapshotJson.countryRestrictions,
          accountTypeOptions: observationDraft.snapshotJson.accountTypeOptions,
          suitabilityQuestions: observationDraft.snapshotJson.suitabilityQuestions,
          depositGateState: observationDraft.snapshotJson.depositGateState,
          fieldHints: observationDraft.fieldHints,
          detectedLabels: observationDraft.detectedLabels,
          operatorNotes: "Saved from browser takeover observation draft.",
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(payload.error ?? "Unable to save draft observation");
        return;
      }
      setMessage("Draft observation saved.");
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
      {observationDraft ? (
        <div className="template-box">
          <strong>Observation draft</strong>
          <p className="mono">{observationDraft.currentUrl}</p>
          {observationDraft.suggestedStage ? <span className="badge blue">{observationDraft.suggestedStage}</span> : null}
          {observationDraft.fieldHints.length > 0 ? (
            <p>
              <strong>Field hints</strong>: {observationDraft.fieldHints.join(", ")}
            </p>
          ) : null}
          {observationDraft.detectedLabels.length > 0 ? (
            <div className="inline-actions">
              {observationDraft.detectedLabels.map((label) => (
                <span className="badge" key={label}>{label}</span>
              ))}
            </div>
          ) : null}
          {humanTaskId ? (
            <button className="button compact secondary" onClick={saveDraftObservation} disabled={busy}>
              {t("tasks.saveDraftObservation")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
