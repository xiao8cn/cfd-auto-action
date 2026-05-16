"use client";

import { Play, RefreshCw } from "lucide-react";
import { useState } from "react";

export function ActionPanel({ firstBrokerId }: { firstBrokerId: string }) {
  const [busy, setBusy] = useState<"refresh" | "run" | null>(null);

  async function refreshBestBrokers() {
    setBusy("refresh");
    await fetch("/api/brokers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refresh: true, topN: 20 }),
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

  return (
    <div className="actions">
      <button className="button" onClick={refreshBestBrokers} disabled={busy !== null} title="Refresh BestBrokers source snapshot">
        <RefreshCw size={16} />
        Refresh Source
      </button>
      <button className="button primary" onClick={startMockRun} disabled={busy !== null} title="Start a mock onboarding run">
        <Play size={16} />
        Start Mock Run
      </button>
    </div>
  );
}
