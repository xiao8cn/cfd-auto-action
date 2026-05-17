import { pathToFileURL } from "node:url";
import { closeDb } from "@/lib/db";
import { startLiveProbeRun } from "@/lib/store";
import type { MaterializedLiveProbe } from "@/lib/types";

export type LiveProbeCliArgs = {
  brokerIds: string[];
};

export function parseLiveProbeArgs(argv: string[]): LiveProbeCliArgs {
  return {
    brokerIds: argv.slice(2).filter((value) => value.trim().length > 0),
  };
}

export function summarizeLiveProbeResult(materialized: MaterializedLiveProbe) {
  return {
    runId: materialized.run.id,
    brokerId: materialized.run.brokerId,
    brokerName: materialized.run.brokerName,
    status: materialized.run.status,
    summary: materialized.run.summary,
    steps: materialized.steps.map((step) => ({
      stage: step.stage,
      status: step.status,
      url: step.url,
      labels: step.detectedLabels,
    })),
    humanTasks: materialized.humanTasks.map((task) => ({
      id: task.id,
      reason: task.reason,
      status: task.status,
      browserSessionRef: task.browserSessionRef,
    })),
    browserSessions: materialized.browserSessions.map((session) => ({
      id: session.id,
      pausedStage: session.pausedStage,
      handoffUrl: session.handoffUrl,
      storageStatePath: session.storageStatePath,
    })),
    nextActions: [
      `Open /tasks or /runs/${materialized.run.id} to continue the browser handoff.`,
      "Do not bypass Cloudflare, CAPTCHA, slider, email, MFA, liveness, KYC, or POA checkpoints.",
      "Close the takeover to generate an observation draft, then save it as assisted observation evidence.",
    ],
  };
}

async function main() {
  const { brokerIds } = parseLiveProbeArgs(process.argv);
  if (brokerIds.length === 0) {
    console.error(JSON.stringify({
      error: "At least one broker id is required",
      usage: "npm run runner:live-probe -- plus500",
    }));
    process.exitCode = 1;
    return;
  }

  try {
    for (const brokerId of brokerIds) {
      const materialized = await startLiveProbeRun(brokerId);
      if (!materialized) {
        console.error(JSON.stringify({
          brokerId,
          error: "Unknown broker target",
        }));
        process.exitCode = 1;
        continue;
      }

      console.log(JSON.stringify(summarizeLiveProbeResult(materialized), null, 2));
    }
  } finally {
    await closeDb();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(async (err) => {
    console.error(JSON.stringify({
      error: err instanceof Error ? err.message : String(err),
    }));
    await closeDb();
    process.exitCode = 1;
  });
}
