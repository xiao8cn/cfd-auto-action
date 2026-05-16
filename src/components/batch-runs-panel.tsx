"use client";

import type { RunnerWorkerHealth } from "@/lib/runner-worker";
import type { RunBatch, RunQueueItem } from "@/lib/types";
import { Play, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function BatchRunsPanel({
  brokerIds,
  batches,
  workerHealth,
}: {
  brokerIds: string[];
  batches: Array<{ batch: RunBatch; queueItems: RunQueueItem[] }>;
  workerHealth: RunnerWorkerHealth;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState<string | null>(null);

  async function createBatch() {
    setBusy("create");
    await fetch("/api/run-batches", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: `Manual CFD batch ${new Date().toLocaleString()}`,
        brokerIds,
        mode: "mock",
        createdBy: "local-operator",
      }),
    });
    window.location.reload();
  }

  async function startItem(id: string) {
    setBusy(id);
    await fetch(`/api/run-queue/${id}/start`, { method: "POST" });
    window.location.reload();
  }

  async function startBatch(id: string) {
    setBusy(id);
    await fetch(`/api/run-batches/${id}/start`, { method: "POST" });
    window.location.reload();
  }

  async function runWorkerOnce() {
    setBusy("worker");
    await fetch("/api/runner-worker/run-once", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ limit: 3 }),
    });
    window.location.reload();
  }

  return (
    <div className="batch-panel">
      <div className="toolbar-row">
        <button className="button primary" onClick={createBatch} disabled={busy !== null || brokerIds.length === 0}>
          <Plus size={16} />
          {t("batches.create")}
        </button>
        <button className="button secondary" onClick={runWorkerOnce} disabled={busy !== null}>
          <Play size={16} />
          {t("batches.runWorkerOnce")}
        </button>
      </div>
      <div className="quality-summary" aria-label="Worker health counters">
        <WorkerMetric label={t("worker.due")} value={workerHealth.due} />
        <WorkerMetric label={t("worker.delayed")} value={workerHealth.delayed} />
        <WorkerMetric label={t("worker.running")} value={workerHealth.running} />
        <WorkerMetric label={t("worker.paused")} value={workerHealth.paused} />
        <WorkerMetric label={t("worker.failedExhausted")} value={workerHealth.failedExhausted} />
      </div>
      <p className="muted microcopy">
        {t("worker.maxAttempts")}: {workerHealth.maxAttempts}
        {workerHealth.nextDueAt ? ` · ${t("worker.nextDueAt")}: ${workerHealth.nextDueAt}` : ""}
      </p>
      <div className="batch-list">
        {batches.length === 0 ? <p className="muted">{t("batches.empty")}</p> : null}
        {batches.slice(0, 4).map(({ batch, queueItems }) => (
          <article className="batch-card" key={batch.id}>
            <div>
              <h4>{batch.name}</h4>
              <p className="mono">{batch.id}</p>
              <p>{batch.summary}</p>
            </div>
            <div className="queue-item">
              <span className="badge">{t(`batchTrigger.${batch.triggerType}`)}</span>
              <span className="badge blue">{batch.status}</span>
              {queueItems.some((item) => item.status === "queued" || item.status === "failed") ? (
                <button className="button compact secondary" onClick={() => startBatch(batch.id)} disabled={busy !== null}>
                  <Play size={14} />
                  {t("batches.startBatch")}
                </button>
              ) : null}
            </div>
            <div className="queue-list">
              {queueItems.map((item) => (
                <div className="queue-item" key={item.id}>
                  <span>
                    <strong>{item.brokerName}</strong> <span className="badge">{item.status}</span>
                  </span>
                  {item.status === "queued" || item.status === "failed" ? (
                    <button className="icon-button" onClick={() => startItem(item.id)} disabled={busy !== null} title={t("batches.startItem")}>
                      <Play size={14} />
                    </button>
                  ) : item.runId ? (
                    <a className="artifact-link" href={`/runs/${item.runId}`}>{t("batches.openRun")}</a>
                  ) : null}
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function WorkerMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="metric">
      <span className="label">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
