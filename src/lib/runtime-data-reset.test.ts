import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  preservedRuntimeTables,
  resetRuntimeData,
  resetRuntimeFiles,
  runtimeDataDirectories,
  runtimeDataTables,
} from "./runtime-data-reset";

type FakeSql = {
  unsafe: (query: string) => Promise<Array<{ count: number }>>;
  begin: <T>(fn: (tx: FakeSql) => Promise<T>) => Promise<T>;
};

function createFakeSql(initialCounts: Record<string, number>) {
  const counts = { ...initialCounts };
  const truncateQueries: string[] = [];

  const sql: FakeSql = {
    async unsafe(query: string) {
      const normalizedQuery = query.toLowerCase();
      if (normalizedQuery.startsWith("select count(*)::int as count from ")) {
        const table = query.slice("select count(*)::int as count from ".length).trim();
        return [{ count: counts[table] ?? 0 }];
      }

      if (normalizedQuery.startsWith("truncate table ")) {
        truncateQueries.push(query);
        for (const table of runtimeDataTables) {
          counts[table] = 0;
        }
        return [];
      }

      throw new Error(`Unexpected SQL: ${query}`);
    },
    async begin(fn) {
      return fn(sql);
    },
  };

  return { sql, truncateQueries };
}

describe("resetRuntimeData", () => {
  it("clears runtime tables while preserving broker source and settings tables", async () => {
    const initialCounts = Object.fromEntries(runtimeDataTables.map((table, index) => [table, index + 1]));
    initialCounts.broker_targets = 11;
    initialCounts.bestbrokers_snapshots = 2;
    initialCounts.automation_settings = 1;

    const { sql, truncateQueries } = createFakeSql(initialCounts);

    const result = await resetRuntimeData(sql);

    expect(truncateQueries).toEqual([
      `truncate table ${runtimeDataTables.join(", ")} restart identity cascade`,
    ]);
    for (const table of runtimeDataTables) {
      expect(result.before[table]).toBeGreaterThan(0);
      expect(result.after[table]).toBe(0);
    }
    for (const table of preservedRuntimeTables) {
      expect(result.before[table]).toBe(initialCounts[table]);
      expect(result.after[table]).toBe(initialCounts[table]);
      expect(truncateQueries[0]).not.toContain(table);
    }
    expect(result.truncatedTables).toEqual(runtimeDataTables);
    expect(result.preservedTables).toEqual(preservedRuntimeTables);
  });
});

describe("resetRuntimeFiles", () => {
  it("removes local runtime artifacts without deleting the runtime directories", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "otacation-reset-"));
    for (const directory of runtimeDataDirectories) {
      await fs.mkdir(path.join(root, directory, "nested"), { recursive: true });
      await fs.writeFile(path.join(root, directory, "nested", "artifact.txt"), "runtime artifact");
    }

    const result = await resetRuntimeFiles(root);

    for (const directory of runtimeDataDirectories) {
      const directoryPath = path.join(root, directory);
      expect(await fs.readdir(directoryPath)).toEqual([]);
      expect(result.directories).toContainEqual({
        directory,
        existed: true,
        removedEntries: 1,
      });
    }

    await fs.rm(root, { recursive: true, force: true });
  });

  it("creates missing runtime directories and reports them as newly created", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "otacation-reset-"));

    const result = await resetRuntimeFiles(root);

    for (const directory of runtimeDataDirectories) {
      expect(await fs.readdir(path.join(root, directory))).toEqual([]);
      expect(result.directories).toContainEqual({
        directory,
        existed: false,
        removedEntries: 0,
      });
    }

    await fs.rm(root, { recursive: true, force: true });
  });
});
