import fs from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import {
  countRuntimeData,
  resetRuntimeData,
  resetRuntimeFiles,
  runtimeDataDirectories,
  type RuntimeDataSql,
} from "../src/lib/runtime-data-reset";

const dbUrl = process.env.DATABASE_URL ?? "postgres://otacation:otacation@localhost:5432/otacation";
const args = new Set(process.argv.slice(2));
const confirmed = args.has("--confirm");
const asJson = args.has("--json");

async function countRuntimeFiles(root = process.cwd()) {
  return Promise.all(
    runtimeDataDirectories.map(async (directory) => {
      const directoryPath = path.join(root, directory);
      const entries = await fs
        .readdir(directoryPath)
        .catch((err: NodeJS.ErrnoException) => (err.code === "ENOENT" ? [] : Promise.reject(err)));

      return {
        directory,
        entries: entries.length,
      };
    }),
  );
}

function printText(payload: unknown) {
  if (asJson) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  console.dir(payload, { depth: null, colors: true });
}

async function main() {
  const sql = postgres(dbUrl, { max: 1 });
  const runtimeSql = sql as unknown as RuntimeDataSql;

  try {
    if (!confirmed) {
      const [databaseCounts, fileCounts] = await Promise.all([
        countRuntimeData(runtimeSql),
        countRuntimeFiles(),
      ]);

      printText({
        mode: "dry-run",
        databaseCounts,
        fileCounts,
        nextStep: "Run `npm run data:reset -- --confirm` to clear local runtime data.",
      });
      return;
    }

    const database = await resetRuntimeData(runtimeSql);
    const files = await resetRuntimeFiles();

    printText({
      mode: "confirmed",
      database,
      files,
    });
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error("Runtime data reset failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
