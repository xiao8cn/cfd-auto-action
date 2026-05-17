"use client";

import type { AutomationSettings, SchedulerExecution } from "@/lib/types";
import type { SecurityAuditEvent } from "@/lib/security-context";
import { RotateCcw, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

type SettingsResponsePatch = Partial<AutomationSettings> | undefined;

export function SettingsPanel({
  settings,
  schedulerExecutions,
  securityAuditEvents,
}: {
  settings: AutomationSettings;
  schedulerExecutions: SchedulerExecution[];
  securityAuditEvents: SecurityAuditEvent[];
}) {
  const t = useTranslations();
  const [defaultRunMode, setDefaultRunMode] = useState<Extract<AutomationSettings["defaultRunMode"], "mock" | "live-probe">>(
    settings.defaultRunMode === "live-probe" ? "live-probe" : "mock",
  );
  const [retentionDays, setRetentionDays] = useState(settings.artifactRetentionDays);
  const [testPersonaRef, setTestPersonaRef] = useState(settings.testPersonaRef);
  const [credentialVaultRef, setCredentialVaultRef] = useState(settings.credentialVaultRef);
  const [scheduleEnabled, setScheduleEnabled] = useState(settings.scheduleEnabled);
  const [scheduleCron, setScheduleCron] = useState(settings.scheduleCron);
  const [sensitiveArtifactPolicy, setSensitiveArtifactPolicy] = useState(settings.sensitiveArtifactPolicy);
  const [busy, setBusy] = useState(false);
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [message, setMessage] = useState<string | undefined>();

  async function save() {
    setBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "x-otacation-operator": "local-operator",
          "x-otacation-role": "admin",
        },
        body: JSON.stringify({
          artifactRetentionDays: retentionDays,
          defaultRunMode: defaultRunMode === "live-probe" ? "live-probe" : "mock",
          testPersonaRef,
          credentialVaultRef,
          scheduleEnabled,
          scheduleCron,
          sensitiveArtifactPolicy,
          updatedBy: "local-operator",
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error ?? t("settings.saveFailed"));
        return;
      }

      const nextSettings = payload.settings as SettingsResponsePatch;
      setRetentionDays(typeof nextSettings?.artifactRetentionDays === "number" ? nextSettings.artifactRetentionDays : retentionDays);
      setDefaultRunMode(nextSettings?.defaultRunMode === "live-probe" || nextSettings?.defaultRunMode === "mock" ? nextSettings.defaultRunMode : defaultRunMode);
      setTestPersonaRef(typeof nextSettings?.testPersonaRef === "string" ? nextSettings.testPersonaRef : testPersonaRef);
      setCredentialVaultRef(typeof nextSettings?.credentialVaultRef === "string" ? nextSettings.credentialVaultRef : credentialVaultRef);
      setScheduleEnabled(typeof nextSettings?.scheduleEnabled === "boolean" ? nextSettings.scheduleEnabled : scheduleEnabled);
      setScheduleCron(typeof nextSettings?.scheduleCron === "string" ? nextSettings.scheduleCron : scheduleCron);
      setSensitiveArtifactPolicy(isSensitiveArtifactPolicy(nextSettings?.sensitiveArtifactPolicy) ? nextSettings.sensitiveArtifactPolicy : sensitiveArtifactPolicy);
      setMessage(t("settings.saved"));
    } finally {
      setBusy(false);
    }
  }

  async function cleanupArtifacts() {
    setCleanupBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch("/api/artifacts/retention/cleanup", {
        method: "POST",
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error ?? t("settings.cleanupFailed"));
        return;
      }

      setMessage(t("settings.cleanupDone", {
        expired: payload.cleanup?.expired ?? 0,
        filesDeleted: payload.cleanup?.filesDeleted ?? 0,
      }));
    } finally {
      setCleanupBusy(false);
    }
  }

  async function runScheduledBatch() {
    setScheduleBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch("/api/schedules/run-due", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ force: true, operator: "local-operator" }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error ?? t("settings.scheduleRunFailed"));
        return;
      }

      if (payload.skipped) {
        setMessage(payload.reason ?? t("settings.scheduleSkipped"));
        return;
      }

      setMessage(t("settings.scheduleRunCreated", {
        count: payload.queueItems?.length ?? 0,
      }));
      window.location.reload();
    } finally {
      setScheduleBusy(false);
    }
  }

  return (
    <div className="settings-grid">
      <div className="settings-field">
        <span>{t("settings.sourceUrl")}</span>
        <strong className="mono">{settings.sourceUrl}</strong>
      </div>
      <label className="settings-field">
        <span>{t("settings.defaultRunMode")}</span>
        <select
          className="compact-input"
          value={defaultRunMode}
          onChange={(event) => setDefaultRunMode(event.target.value === "live-probe" ? "live-probe" : "mock")}
        >
          <option value="mock">{t("runMode.mock")}</option>
          <option value="live-probe">{t("runMode.live-probe")}</option>
        </select>
      </label>
      <label className="settings-field">
        <span>{t("settings.retention")}</span>
        <input
          className="compact-input"
          type="number"
          min={1}
          max={365}
          value={retentionDays}
          onChange={(event) => setRetentionDays(Number(event.target.value))}
        />
      </label>
      <label className="settings-field">
        <span>{t("settings.sensitivePolicy")}</span>
        <select
          className="compact-input"
          value={sensitiveArtifactPolicy}
          onChange={(event) => setSensitiveArtifactPolicy(event.target.value as AutomationSettings["sensitiveArtifactPolicy"])}
        >
          <option value="allow-raw-test-only">{t("sensitiveArtifactPolicy.allow-raw-test-only")}</option>
          <option value="skip-raw">{t("sensitiveArtifactPolicy.skip-raw")}</option>
          <option value="redacted-only">{t("sensitiveArtifactPolicy.redacted-only")}</option>
        </select>
      </label>
      <label className="settings-field">
        <span>{t("settings.testPersonaRef")}</span>
        <input
          className="compact-input"
          value={testPersonaRef}
          onChange={(event) => setTestPersonaRef(event.target.value)}
        />
      </label>
      <label className="settings-field">
        <span>{t("settings.credentialVaultRef")}</span>
        <input
          className="compact-input"
          value={credentialVaultRef}
          onChange={(event) => setCredentialVaultRef(event.target.value)}
        />
      </label>
      <label className="settings-field inline">
        <input
          type="checkbox"
          checked={scheduleEnabled}
          onChange={(event) => setScheduleEnabled(event.target.checked)}
        />
        <span>{t("settings.scheduleEnabled")}</span>
      </label>
      <label className="settings-field">
        <span>{t("settings.scheduleCron")}</span>
        <input
          className="compact-input mono"
          value={scheduleCron}
          onChange={(event) => setScheduleCron(event.target.value)}
        />
      </label>
      <div className="settings-field wide">
        <span>{t("settings.schedulerExecutions")}</span>
        <div className="queue-list">
          {schedulerExecutions.length === 0 ? <span className="muted">{t("settings.noSchedulerExecutions")}</span> : null}
          {schedulerExecutions.slice(0, 3).map((execution) => (
            <div className="queue-item" key={execution.id}>
              <span className="mono">{execution.status}</span>
              <span className="muted">{execution.checkedAt}</span>
              <span className="muted">{execution.summary}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="settings-field wide">
        <span>
          {t("settings.securityAudit")} · <a className="artifact-link" href="/security-audit">{t("securityAudit.openFullLog")}</a>
        </span>
        <div className="queue-list">
          {securityAuditEvents.length === 0 ? <span className="muted">{t("settings.noSecurityAudit")}</span> : null}
          {securityAuditEvents.slice(0, 4).map((event) => (
            <div className="queue-item" key={event.id}>
              <span className="mono">{event.outcome}</span>
              <span>{event.action}</span>
              <span className="muted">{event.operator} · {event.createdAt}</span>
              <span className="muted">{event.summary}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="settings-actions">
        <button className="button compact primary" onClick={save} disabled={busy}>
          <Save size={15} />
          {t("settings.save")}
        </button>
        <button className="button compact secondary" onClick={cleanupArtifacts} disabled={cleanupBusy}>
          <RotateCcw size={15} />
          {t("settings.cleanup")}
        </button>
        <button className="button compact secondary" onClick={runScheduledBatch} disabled={scheduleBusy}>
          <RotateCcw size={15} />
          {t("settings.runScheduleNow")}
        </button>
        {message ? <span className="muted microcopy">{message}</span> : null}
      </div>
    </div>
  );
}

function isSensitiveArtifactPolicy(value: unknown): value is AutomationSettings["sensitiveArtifactPolicy"] {
  return value === "allow-raw-test-only" || value === "skip-raw" || value === "redacted-only";
}
