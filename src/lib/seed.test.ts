import fs from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ensureSchema, resetSchemaEnsureForTests } from "@/lib/seed";

describe("schema initialization", () => {
  afterEach(() => {
    resetSchemaEnsureForTests();
  });

  it("serializes concurrent schema initialization attempts", async () => {
    resetSchemaEnsureForTests();
    const schemaPath = path.join(process.cwd(), "src", "lib", "schema.sql");
    const expectedStatements = (await fs.readFile(schemaPath, "utf8"))
      .split(";")
      .map((statement) => statement.trim())
      .filter(Boolean)
      .length;
    const executed: string[] = [];
    const sql = {
      unsafe: async (statement: string) => {
        executed.push(statement);
      },
    };

    await Promise.all([
      ensureSchema(sql as never),
      ensureSchema(sql as never),
    ]);

    expect(executed).toHaveLength(expectedStatements);
  });
});
