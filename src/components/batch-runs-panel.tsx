"use client";

import type { RunnerWorkerHealth } from "@/lib/runner-worker";
import type { RunBatch, RunMode, RunQueueGovernanceAction, RunQueueItem, RunnerWorkerExecution } from "@/lib/types";
import { Play, Plus, Radar } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

type BatchRunMode = Extract<RunMode, "mock" | "live-probe">;
type BatchBrokerOption = {
  id: string;
  name: string;
};

export function BatchRunsPanel({
  brokers,
  batches,
  workerHealth,
  workerExecutions,
  defaultRunMode,
}: {
  brokers: BatchBrokerOption[];
  batches: Array<{ batch: RunBatch; queueItems: RunQueueItem[] }>;
  workerHealth: RunnerWorkerHealth;
  workerExecutions: RunnerWorkerExecution[];
  defaultRunMode: RunMode;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState<string | null>(null);
  const [batchMode, setBatchMode] = useState<BatchRunMode>(
    defaultRunMode === "live-probe" ? "live-probe" : "mock",
  );
  const [selectedBrokerIds, setSelectedBrokerIds] = useState(() => brokers.map((broker) => broker.id));

  function toggleBroker(id: string, checked: boolean) {
    setSelectedBrokerIds((current) =>
      checked
        ? [...current, id].filter((brokerId, index, list) => list.indexOf(brokerId) === index)
        : current.filter((brokerId) => brokerId !== id)
    );
  }

  async function createBatch() {
    setBusy("create");
    await fetch("/api/run-batches", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: `Manual CFD batch ${new Date().toLocaleString()}`,
        brokerIds: selectedBrokerIds,
        mode: batchMode,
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

  async function governItem(id: string, action: RunQueueGovernanceAction) {
    setBusy(`${action}:${id}`);
    await fetch(`/api/run-queue/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action,
        operator: "local-operator",
        notes: `${action} from batch runs panel`,
      }),
    });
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
        <button className="button primary" onClick={createBatch} disabled={busy !== null || selectedBrokerIds.length === 0}>
          <Plus size={16} />
          {t("batches.create")}
        </button>
        <span className="inline-actions" aria-label={t("batches.modeLabel")}>
          <span className="muted microcopy">{t("batches.modeLabel")}</span>
          <button
            className={`button compact ${batchMode === "mock" ? "primary" : "secondary"}`}
            onClick={() => setBatchMode("mock")}
            disabled={busy !== null}
          >
            <Play size={14} />
            {t("batches.modeMock")}
          </button>
          <button
            className={`button compact ${batchMode === "live-probe" ? "primary" : "secondary"}`}
            onClick={() => setBatchMode("live-probe")}
            disabled={busy !== null}
          >
            <Radar size={14} />
            {t("batches.modeLiveProbe")}
          </button>
        </span>
        <button className="button secondary" onClick={runWorkerOnce} disabled={busy !== null}>
          <Play size={16} />
          {t("batches.runWorkerOnce")}
        </button>
      </div>
      <div className="queue-list" aria-label={t("batches.brokerSelection")}>
        <div className="queue-item">
          <strong>{t("batches.brokerSelection")}</strong>
          <span className="inline-actions">
            <button className="button compact secondary" onClick={() => setSelectedBrokerIds(brokers.map((broker) => broker.id))} disabled={busy !== null}>
              {t("batches.selectAllBrokers")}
            </button>
            <button className="button compact secondary" onClick={() => setSelectedBrokerIds([])} disabled={busy !== null}>
              {t("batches.clearBrokers")}
            </button>
          </span>
        </div>
        <div className="stage-grid" aria-label={t("batches.selectedBrokerCount", { count: selectedBrokerIds.length })}>
          {brokers.map((broker) => (
            <label className="stage-chip" key={broker.id}>
              <input
                type="checkbox"
                checked={selectedBrokerIds.includes(broker.id)}
                onChange={(event) => toggleBroker(broker.id, event.currentTarget.checked)}
                disabled={busy !== null}
              />
              {broker.name}
            </label>
          ))}
        </div>
      </div>
      <div className="quality-summary" aria-label="Worker health counters">
        <WorkerMetric label={t("worker.due")} value={workerHealth.due} />
        <WorkerMetric label={t("worker.delayed")} value={workerHealth.delayed} />
        <WorkerMetric label={t("worker.running")} value={workerHealth.running} />
        <WorkerMetric label={t("worker.staleRunning")} value={workerHealth.staleRunning} />
        <WorkerMetric label={t("worker.paused")} value={workerHealth.paused} />
        <WorkerMetric label={t("worker.failedExhausted")} value={workerHealth.failedExhausted} />
      </div>
      <p className="muted microcopy">
        {t("worker.maxAttempts")}: {workerHealth.maxAttempts}
        {workerHealth.nextDueAt ? ` · ${t("worker.nextDueAt")}: ${workerHealth.nextDueAt}` : ""}
      </p>
      <div className="queue-list" aria-label="Recent worker executions">
        <strong>{t("worker.executions")}</strong>
        {workerExecutions.length === 0 ? <span className="muted">{t("worker.noExecutions")}</span> : null}
        {workerExecutions.slice(0, 3).map((execution) => (
          <div className="queue-item" key={execution.id}>
            <span>
              <span className="badge blue">{execution.triggerType}</span>{" "}
              <strong>{execution.status}</strong>{" "}
              <span className="muted">{execution.startedAt}</span>
            </span>
            <span className="mono">
              {execution.summary.processed}/{execution.summary.completed}/{execution.summary.paused}/{execution.summary.failed}
              {typeof execution.summary.recoveredStale === "number"
                ? ` · ${t("worker.recoveredStale")}: ${execution.summary.recoveredStale}`
                : ""}
            </span>
          </div>
        ))}
      </div>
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
                  <QueueGovernanceControls item={item} busy={busy !== null} onAction={governItem} />
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function QueueGovernanceControls({
  item,
  busy,
  onAction,
}: {
  item: RunQueueItem;
  busy: boolean;
  onAction: (id: string, action: RunQueueGovernanceAction) => void;
}) {
  const t = useTranslations();

  if (item.status === "completed" || item.status === "paused" || item.status === "skipped" || item.status === "cancelled") {
    return null;
  }

  return (
    <span className="inline-actions">
      {item.status === "failed" ? (
        <button className="button compact secondary" onClick={() => onAction(item.id, "retry-now")} disabled={busy}>
          {t("worker.retryNow")}
        </button>
      ) : null}
      {item.status === "failed" || item.status === "running" ? (
        <button className="button compact secondary" onClick={() => onAction(item.id, "requeue")} disabled={busy}>
          {t("worker.requeue")}
        </button>
      ) : null}
      <button className="button compact secondary" onClick={() => onAction(item.id, "cancel")} disabled={busy}>
        {t("worker.cancelItem")}
      </button>
    </span>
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
