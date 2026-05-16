import { ActionPanel } from "@/components/action-panel";
import { getBrokerMatrix, getOperationalSummary, getRunDetail, listChanges, listHumanTasks, listRuns } from "@/lib/store";
import type { FlowStage, StepStatus } from "@/lib/types";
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

const stageLabels: Array<[FlowStage, string]> = [
  ["official-site", "Site"],
  ["signup", "Signup"],
  ["email-verification", "Email"],
  ["profile", "Profile"],
  ["suitability", "Suit"],
  ["kyc", "KYC"],
  ["poa", "POA"],
];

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
            <h1>Otacation</h1>
            <p>Broker flow monitor</p>
          </div>
        </div>
        <nav className="nav" aria-label="Primary navigation">
          <a className="nav-item active" href="#dashboard">
            <BarChart3 size={16} /> Dashboard
          </a>
          <a className="nav-item" href="#source">
            <Database size={16} /> BestBrokers Monitor
          </a>
          <a className="nav-item" href="#matrix">
            <ListChecks size={16} /> Broker Matrix
          </a>
          <a className="nav-item" href="#tasks">
            <CirclePause size={16} /> Human Tasks
          </a>
          <a className="nav-item" href="#changes">
            <FileDiff size={16} /> Change Log
          </a>
          <a className="nav-item" href="#settings">
            <Settings size={16} /> Settings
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
          <Metric icon={<Globe2 size={15} />} label="Top N targets" value={summary.topN} />
          <Metric icon={<ShieldCheck size={15} />} label="Enabled brokers" value={summary.enabledTargets} />
          <Metric icon={<Clock3 size={15} />} label="Runs recorded" value={summary.runs} />
          <Metric icon={<CirclePause size={15} />} label="Paused runs" value={summary.pausedRuns} />
          <Metric icon={<AlertTriangle size={15} />} label="Human tasks" value={summary.openHumanTasks} />
          <Metric icon={<History size={15} />} label="Changes" value={summary.changes} />
        </section>

        <section className="section" id="source">
          <div className="section-header">
            <div>
              <h3>BestBrokers Monitor</h3>
              <p>
                Source status: <span className={`badge ${summary.sourceStatus === "live" ? "green" : "yellow"}`}>{summary.sourceStatus}</span>{" "}
                captured <span className="mono">{summary.sourceCapturedAt}</span>
              </p>
            </div>
            <span className="badge blue">Top 20 target pool</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Broker</th>
                  <th>Official Site</th>
                  <th>Script Profile</th>
                  <th>Last Run</th>
                  <th>Open Tasks</th>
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
                          BestBrokers review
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
                        <span className={`badge ${statusTone[broker.latestRun.status]}`}>{broker.latestRun.status}</span>
                      ) : (
                        <span className="badge">not-run</span>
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
              <h3>Broker Matrix</h3>
              <p>Stage status across the Top 20 automation target pool.</p>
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
                  <th>Broker</th>
                  <th>Stages</th>
                  <th>Latest Summary</th>
                  <th>Changes</th>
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
                          <StageDot key={stage} status={broker.stageStatuses[stage]} label={label} />
                        ))}
                      </div>
                    </td>
                    <td className="muted">{broker.latestRun?.summary ?? "No automation run yet."}</td>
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
                <h3>Latest Run Detail</h3>
                <p>Timeline and privacy handling for the most recent run.</p>
              </div>
              {latestDetail ? <span className={`badge ${statusTone[latestDetail.run.status]}`}>{latestDetail.run.status}</span> : null}
            </div>
            <div className="timeline">
              {latestDetail?.steps.map((step) => (
                <article className="timeline-item" key={step.id}>
                  <div>
                    <span className={`badge ${statusTone[step.status]}`}>{step.status}</span>
                    <p className="mono">{step.stage}</p>
                  </div>
                  <div>
                    <h4>{step.url}</h4>
                    <p>{step.notes}</p>
                  </div>
                  {step.sensitive ? (
                    <span className="badge red">
                      <Lock size={13} /> sensitive
                    </span>
                  ) : (
                    <span className="badge green">
                      <Check size={13} /> capturable
                    </span>
                  )}
                </article>
              )) ?? <p className="muted">No runs yet.</p>}
            </div>
          </section>

          <section className="section" id="tasks">
            <div className="section-header">
              <div>
                <h3>Human Task Queue</h3>
                <p>Verification checkpoints that require authorized operator action.</p>
              </div>
            </div>
            <div className="task-list">
              {humanTasks.map((task) => (
                <article className="task" key={task.id}>
                  <h4>
                    {task.brokerName} <span className="badge yellow">{task.reason}</span>
                  </h4>
                  <p>{task.instructions}</p>
                  <p className="mono">{task.browserSessionRef}</p>
                </article>
              ))}
              {humanTasks.length === 0 ? <p className="muted">No open human tasks.</p> : null}
            </div>
          </section>
        </div>

        <section className="section" id="changes">
          <div className="section-header">
            <div>
              <h3>Change Log</h3>
              <p>BestBrokers ranking deltas and broker onboarding changes.</p>
            </div>
          </div>
          <div className="change-list">
            {changes.map((change) => (
              <article className="change" key={change.id}>
                <h4>
                  {change.brokerName} <span className={`badge ${change.severity === "high" ? "red" : change.severity === "medium" ? "yellow" : "blue"}`}>{change.severity}</span>
                </h4>
                <p>
                  <strong>{change.changedArea}</strong>: {change.summary}
                </p>
              </article>
            ))}
          </div>
        </section>

        <p className="footer-note" id="settings">
          Safety policy: Cloudflare, CAPTCHA, sliders, email verification, MFA, liveness, KYC, and POA gates are human-assisted checkpoints. Raw sensitive screenshots and identity documents are not persisted.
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

function StageDot({ status, label }: { status: StepStatus | "not-run"; label: string }) {
  return (
    <span className={`stage-dot ${status}`} title={`${label}: ${status}`} aria-label={`${label}: ${status}`}>
      {status === "passed" ? <Check size={12} /> : status === "paused" ? <CirclePause size={12} /> : status === "failed" ? "!" : label.slice(0, 1)}
    </span>
  );
}
