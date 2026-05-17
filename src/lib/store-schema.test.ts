import { beforeEach, describe, expect, it, vi } from "vitest";

const queryLog: string[] = [];

const sql = Object.assign(
  (strings: TemplateStringsArray) => {
    queryLog.push(strings.raw.join("?"));
    return Promise.resolve([]);
  },
  {
    array: (values: unknown[]) => values,
    json: (value: unknown) => value,
  },
);

const ensureSchema = vi.fn(async () => {
  queryLog.push("ensureSchema");
});

vi.mock("@/lib/db", () => ({
  getDb: () => sql,
  waitForInitialSeed: vi.fn(async () => sql),
}));

vi.mock("@/lib/seed", async () => {
  const actual = await vi.importActual<typeof import("@/lib/seed")>("@/lib/seed");
  return {
    ...actual,
    ensureSchema,
  };
});

describe("store schema initialization", () => {
  beforeEach(() => {
    queryLog.length = 0;
    ensureSchema.mockClear();
  });

  it("waits for schema initialization before listing human tasks with inbox evidence", async () => {
    const { listHumanTasks } = await import("@/lib/store");

    await listHumanTasks();

    expect(ensureSchema).toHaveBeenCalledWith(sql);
    expect(queryLog[0]).toBe("ensureSchema");
    expect(queryLog.slice(1)).toEqual([
      "select * from human_tasks order by created_at desc",
      "select * from test_inbox_evidence order by created_at desc",
      "select * from assisted_observations order by created_at desc",
    ]);
  });

  it("waits for schema initialization before loading broker visual diff decisions", async () => {
    const { getBrokerBusinessProfile } = await import("@/lib/store");

    await getBrokerBusinessProfile("fusion-markets");

    expect(ensureSchema).toHaveBeenCalledWith(sql);
    expect(queryLog[0]).toBe("ensureSchema");
    expect(queryLog[1]).toBe("select * from broker_targets where id = ?");
  });
});
