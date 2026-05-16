import { ActionPanel } from "@/components/action-panel";
import { getBrokerMatrix, getOperationalSummary, getRunDetail, listChanges, listHumanTasks, listRuns } from "@/lib/store";
import type { FlowStage, StepStatus } from "@/lib/types";
import { getTranslations } from "next-intl/server";
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Check,
  CirclePause,
  Clock3,
  Database,
  FileDiff,
  Globe2,
  History,
  ListChecks,
  Lock,
  Settings,
  ShieldCheck,
} from "lucide-react";

const statusTone: Record<string, string> = {
  completed: "green",
  passed: "green",
  paused: "yellow",
  running: "blue",
  failed: "red",
  open: "yellow",
  "not-run": "",
};

export default async function Home() {
  const t = await getTranslations();

  const stageLabels: Array<[FlowStage, string]> = [
    ["official-site", t("stages.official-site")],
    ["signup", t("stages.signup")],
    ["email-verification", t("stages.email-verification")],
    ["profile", t("stages.profile")],
    ["suitability", t("stages.suitability")],
    ["kyc", t("stages.kyc")],
    ["poa", t("stages.poa")],
  ];

  const [summary, matrix, runs, humanTasks, changes] = await Promise.all([
    getOperationalSummary(),
    getBrokerMatrix(),
    listRuns(),
    listHumanTasks(),
    listChanges(),
  ]);
  const latestDetail = runs[0] ? await getRunDetail(runs[0].id) : undefined;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Bot size={20} />
          </div>
          <div>
            <h1>{t("brand.title")}</h1>
            <p>{t("brand.subtitle")}</p>
          </div>
        </div>
        <nav className="nav" aria-label="Primary navigation">
          <a className="nav-item active" href="#dashboard">
            <BarChart3 size={16} /> {t("nav.dashboard")}
          </a>
          <a className="nav-item" href="#source">
            <Database size={16} /> {t("nav.source")}
          </a>
          <a className="nav-item" href="#matrix">
            <ListChecks size={16} /> {t("nav.matrix")}
          </a>
          <a className="nav-item" href="#tasks">
            <CirclePause size={16} /> {t("nav.tasks")}
          </a>
          <a className="nav-item" href="#changes">
            <FileDiff size={16} /> {t("nav.changes")}
          </a>
          <a className="nav-item" href="#settings">
            <Settings size={16} /> {t("nav.settings")}
          </a>
        </nav>
      </aside>

      <main className="main" id="dashboard">
        <div className="topbar">
          <div>
            <p className="eyebrow">BestBrokers source &gt; Top 20 broker automation targets</p>
            <h2>Broker KYC Flow Automation Results Portal</h2>
            <p>
              BestBrokers is monitored as a ranking and broker-information source. The automation pool is the current Top 20 broker websites derived from that source, with defensive verification routed to human tasks.
            </p>
          </div>
          <ActionPanel firstBrokerId={matrix[0]?.id ?? "activtrades"} />
        </div>

        <section className="grid metrics" aria-label="Operational summary">
          <Metric icon={<Globe2 size={15} />} label={t("metrics.topN")} value={summary.topN} />
          <Metric icon={<ShieldCheck size={15} />} label={t("metrics.enabledBrokers")} value={summary.enabledTargets} />
          <Metric icon={<Clock3 size={15} />} label={t("metrics.runsRecorded")} value={summary.runs} />
          <Metric icon={<CirclePause size={15} />} label={t("metrics.pausedRuns")} value={summary.pausedRuns} />
          <Metric icon={<AlertTriangle size={15} />} label={t("metrics.humanTasks")} value={summary.openHumanTasks} />
          <Metric icon={<History size={15} />} label={t("metrics.changes")} value={summary.changes} />
        </section>

        <section className="section" id="source">
          <div className="section-header">
            <div>
              <h3>{t("sections.sourceMonitor")}</h3>
              <p>
                {t("source.statusLabel")}: <span className={`badge ${summary.sourceStatus === "live" ? "green" : "yellow"}`}>{t(`sourceStatus.${summary.sourceStatus}`)}</span>{" "}
                {t("source.capturedAt")} <span className="mono">{summary.sourceCapturedAt}</span>
              </p>
            </div>
            <span className="badge blue">{t("source.targetPool")}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("table.rank")}</th>
                  <th>{t("table.broker")}</th>
                  <th>{t("table.officialSite")}</th>
                  <th>{t("table.scriptProfile")}</th>
                  <th>{t("table.lastRun")}</th>
                  <th>{t("table.openTasks")}</th>
                </tr>
              </thead>
              <tbody>
                {matrix.map((broker) => (
                  <tr key={broker.id}>
                    <td className="mono">#{broker.bestBrokersRank}</td>
                    <td>
                      <div className="broker-cell">
                        <strong>{broker.name}</strong>
                        <a className="muted" href={broker.bestBrokersReviewUrl} target="_blank">
                          {t("table.review")}
                        </a>
                      </div>
                    </td>
                    <td>
                      <a href={broker.canonicalUrl} target="_blank">
                        {broker.canonicalUrl.replace(/^https?:\/\//, "")}
                      </a>
                    </td>
                    <td className="mono">{broker.scriptProfile}</td>
                    <td>
                      {broker.latestRun ? (
                        <span className={`badge ${statusTone[broker.latestRun.status]}`}>{t(`status.${broker.latestRun.status}`)}</span>
                      ) : (
                        <span className="badge">{t("status.notRun")}</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${broker.openHumanTasks > 0 ? "yellow" : ""}`}>{broker.openHumanTasks}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="section" id="matrix">
          <div className="section-header">
            <div>
              <h3>{t("sections.brokerMatrix")}</h3>
              <p>{t("sections.brokerMatrixDesc")}</p>
            </div>
            <div className="stage-grid" aria-label="Stage legend">
              {stageLabels.map(([, label]) => (
                <span className="badge" key={label}>
                  {label}
                </span>
              ))}
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("table.broker")}</th>
                  <th>{t("table.stages")}</th>
                  <th>{t("table.latestSummary")}</th>
                  <th>{t("metrics.changes")}</th>
                </tr>
              </thead>
              <tbody>
                {matrix.map((broker) => (
                  <tr key={broker.id}>
                    <td>
                      <strong>{broker.name}</strong>
                    </td>
                    <td>
                      <div className="stage-grid">
                        {stageLabels.map(([stage, label]) => (
                          <StageDot key={stage} status={broker.stageStatuses[stage]} label={label} translatedStatus={t(`status.${broker.stageStatuses[stage]}`)} />
                        ))}
                      </div>
                    </td>
                    <td className="muted">{broker.latestRun?.summary ?? t("errors.runNotFound")}</td>
                    <td>
                      <span className={`badge ${broker.changeCount > 0 ? "blue" : ""}`}>{broker.changeCount}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="two-col">
          <section className="section">
            <div className="section-header">
              <div>
                <h3>{t("sections.latestRun")}</h3>
                <p>{t("sections.latestRunDesc")}</p>
              </div>
              {latestDetail ? <span className={`badge ${statusTone[latestDetail.run.status]}`}>{t(`status.${latestDetail.run.status}`)}</span> : null}
            </div>
            <div className="timeline">
              {latestDetail?.steps.map((step) => (
                <article className="timeline-item" key={step.id}>
                  <div>
                    <span className={`badge ${statusTone[step.status]}`}>{t(`status.${step.status}`)}</span>
                    <p className="mono">{step.stage}</p>
                  </div>
                  <div>
                    <h4>{step.url}</h4>
                    <p>{step.notes}</p>
                  </div>
                  {step.sensitive ? (
                    <span className="badge red">
                      <Lock size={13} /> {t("privacy.sensitive")}
                    </span>
                  ) : (
                    <span className="badge green">
                      <Check size={13} /> {t("privacy.capturable")}
                    </span>
                  )}
                </article>
              )) ?? <p className="muted">{t("errors.runNotFound")}</p>}
            </div>
          </section>

          <section className="section" id="tasks">
            <div className="section-header">
              <div>
                <h3>{t("sections.humanTasks")}</h3>
                <p>{t("sections.humanTasksDesc")}</p>
              </div>
            </div>
            <div className="task-list">
              {humanTasks.map((task) => (
                <article className="task" key={task.id}>
                  <h4>
                    {task.brokerName} <span className="badge yellow">{t(`taskReason.${task.reason}`)}</span>
                  </h4>
                  <p>{task.instructions}</p>
                  <p className="mono">{task.browserSessionRef}</p>
                </article>
              ))}
              {humanTasks.length === 0 ? <p className="muted">{t("errors.taskNotFound")}</p> : null}
            </div>
          </section>
        </div>

        <section className="section" id="changes">
          <div className="section-header">
            <div>
              <h3>{t("sections.changeLog")}</h3>
              <p>{t("sections.changeLogDesc")}</p>
            </div>
          </div>
          <div className="change-list">
            {changes.map((change) => (
              <article className="change" key={change.id}>
                <h4>
                  {change.brokerName} <span className={`badge ${change.severity === "high" ? "red" : change.severity === "medium" ? "yellow" : "blue"}`}>{t(`severity.${change.severity}`)}</span>
                </h4>
                <p>
                  <strong>{change.changedArea}</strong>: {change.summary}
                </p>
              </article>
            ))}
          </div>
        </section>

        <p className="footer-note" id="settings">
          {t("safety")}
        </p>
      </main>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div className="metric">
      <span className="label">
        {icon}
        {label}
      </span>
      <strong>{value}</strong>
    </div>
  );
}

function StageDot({ status, label, translatedStatus }: { status: StepStatus | "not-run"; label: string; translatedStatus: string }) {
  return (
    <span className={`stage-dot ${status}`} title={`${label}: ${translatedStatus}`} aria-label={`${label}: ${translatedStatus}`}>
      {status === "passed" ? <Check size={12} /> : status === "paused" ? <CirclePause size={12} /> : status === "failed" ? "!" : label.slice(0, 1)}
    </span>
  );
}
