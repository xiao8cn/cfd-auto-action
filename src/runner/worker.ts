import { closeDb } from "@/lib/db";
import { getRunnerWorkerHealth, runDueQueueItems } from "@/lib/store";

const intervalMs = Number(process.env.RUNNER_WORKER_INTERVAL_MS ?? 30_000);
const limit = Number(process.env.RUNNER_WORKER_LIMIT ?? 3);
const once = process.env.RUNNER_WORKER_ONCE === "1";

async function runIteration() {
  const result = await runDueQueueItems({
    limit,
    triggerType: once ? "worker-once" : "worker-loop",
    operator: "local-worker",
  });
  const health = await getRunnerWorkerHealth();
  console.log(JSON.stringify({
    processedAt: result.processedAt,
    summary: result.summary,
    worker: health,
  }));
}

async function main() {
  if (once) {
    await runIteration();
    await closeDb();
    return;
  }

  console.log(JSON.stringify({
    message: "Runner worker started",
    intervalMs,
    limit,
  }));

  let stopped = false;
  const stop = () => {
    stopped = true;
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  while (!stopped) {
    try {
      await runIteration();
    } catch (err) {
      console.error(JSON.stringify({
        message: "Runner worker iteration failed",
        error: err instanceof Error ? err.message : String(err),
      }));
    }

    await sleep(intervalMs);
  }

  await closeDb();
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch(async (err) => {
  console.error(JSON.stringify({
    message: "Runner worker exited with error",
    error: err instanceof Error ? err.message : String(err),
  }));
  await closeDb();
  process.exitCode = 1;
});
