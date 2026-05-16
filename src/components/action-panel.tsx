"use client";

import { Play, Radar, RefreshCw, Languages } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

export function ActionPanel({ firstBrokerId }: { firstBrokerId: string }) {
  const t = useTranslations();
  const [busy, setBusy] = useState<"refresh" | "run" | "live-probe" | null>(null);

  async function refreshBestBrokers() {
    setBusy("refresh");
    await fetch("/api/brokers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refresh: true, createBatchOnChanges: true }),
    });
    window.location.reload();
  }

  async function startMockRun() {
    setBusy("run");
    await fetch("/api/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ brokerId: firstBrokerId }),
    });
    window.location.reload();
  }

  async function startLiveProbe() {
    setBusy("live-probe");
    await fetch("/api/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ brokerId: firstBrokerId, mode: "live-probe" }),
    });
    window.location.reload();
  }

  function switchLanguage() {
    const current = document.cookie.match(/locale=(zh|en)/)?.[1] ?? "zh";
    const next = current === "zh" ? "en" : "zh";
    document.cookie = `locale=${next}; path=/; max-age=31536000`;
    window.location.reload();
  }

  return (
    <div className="actions">
      <button className="button" onClick={refreshBestBrokers} disabled={busy !== null} title={t("actions.refreshSource")}>
        <RefreshCw size={16} />
        {t("actions.refreshSource")}
      </button>
      <button className="button primary" onClick={startMockRun} disabled={busy !== null} title={t("actions.startMockRun")}>
        <Play size={16} />
        {t("actions.startMockRun")}
      </button>
      <button className="button primary" onClick={startLiveProbe} disabled={busy !== null} title={t("actions.startLiveProbe")}>
        <Radar size={16} />
        {t("actions.startLiveProbe")}
      </button>
      <button className="button" onClick={switchLanguage} disabled={busy !== null} title={t("actions.switchLanguage")}>
        <Languages size={16} />
        {t("actions.switchLanguage")}
      </button>
    </div>
  );
}
