import fs from "node:fs/promises";
import path from "node:path";

export const runtimeDataTables = [
  "visual_diff_decisions",
  "business_diffs",
  "step_business_snapshots",
  "resume_checkpoints",
  "security_audit_events",
  "scheduler_executions",
  "runner_worker_executions",
  "run_queue_items",
  "run_batches",
  "test_inbox_evidence",
  "assisted_observations",
  "artifacts",
  "browser_sessions",
  "human_tasks",
  "change_records",
  "flow_steps",
  "automation_runs",
] as const;

export const preservedRuntimeTables = [
  "broker_targets",
  "bestbrokers_snapshots",
  "automation_settings",
] as const;

export const countedRuntimeTables = [...runtimeDataTables, ...preservedRuntimeTables] as const;

export const runtimeDataDirectories = ["artifacts", "browser-sessions", "test-results"] as const;

export type RuntimeDataTable = (typeof runtimeDataTables)[number];
export type PreservedRuntimeTable = (typeof preservedRuntimeTables)[number];
export type CountedRuntimeTable = (typeof countedRuntimeTables)[number];
export type RuntimeDataDirectory = (typeof runtimeDataDirectories)[number];

export type RuntimeDataCounts = Record<CountedRuntimeTable, number>;

export type RuntimeDataResetResult = {
  before: RuntimeDataCounts;
  after: RuntimeDataCounts;
  truncatedTables: readonly RuntimeDataTable[];
  preservedTables: readonly PreservedRuntimeTable[];
};

export type RuntimeFileResetResult = {
  directories: Array<{
    directory: RuntimeDataDirectory;
    existed: boolean;
    removedEntries: number;
  }>;
};

export type RuntimeDataQuery = {
  unsafe: (query: string) => Promise<unknown>;
};

export type RuntimeDataSql = RuntimeDataQuery & {
  begin: <T>(fn: (tx: RuntimeDataQuery) => Promise<T>) => Promise<T>;
};

type CountRow = {
  count: number | string;
};

export async function countRuntimeData(sql: RuntimeDataQuery): Promise<RuntimeDataCounts> {
  const entries = await Promise.all(
    countedRuntimeTables.map(async (table) => {
      const rows = (await sql.unsafe(`select count(*)::int as count from ${table}`)) as CountRow[];
      return [table, Number(rows[0]?.count ?? 0)] as const;
    }),
  );

  return Object.fromEntries(entries) as RuntimeDataCounts;
}

export async function resetRuntimeData(sql: RuntimeDataSql): Promise<RuntimeDataResetResult> {
  const before = await countRuntimeData(sql);

  await sql.begin(async (tx) => {
    await tx.unsafe(`truncate table ${runtimeDataTables.join(", ")} restart identity cascade`);
  });

  const after = await countRuntimeData(sql);

  return {
    before,
    after,
    truncatedTables: runtimeDataTables,
    preservedTables: preservedRuntimeTables,
  };
}

export async function resetRuntimeFiles(root = process.cwd()): Promise<RuntimeFileResetResult> {
  const directories = await Promise.all(
    runtimeDataDirectories.map(async (directory) => {
      const directoryPath = path.join(root, directory);
      const existed = await fs
        .stat(directoryPath)
        .then((stat) => stat.isDirectory())
        .catch(() => false);
      await fs.mkdir(directoryPath, { recursive: true });
      const entries = await fs.readdir(directoryPath);

      await Promise.all(
        entries.map((entry) => fs.rm(path.join(directoryPath, entry), { recursive: true, force: true })),
      );

      return {
        directory,
        existed,
        removedEntries: entries.length,
      };
    }),
  );

  return { directories };
}
