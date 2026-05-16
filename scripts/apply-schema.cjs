/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");
const postgres = require("postgres");

const dbUrl = process.env.DATABASE_URL ?? "postgres://otacation:otacation@localhost:5432/otacation";
const sql = postgres(dbUrl, { max: 1 });

async function main() {
  const schemaPath = path.join(process.cwd(), "src", "lib", "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf-8");

  const statements = schemaSql
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  console.log(`Applying ${statements.length} schema statements...`);

  for (let i = 0; i < statements.length; i++) {
    const stmt = statements[i] + ";";
    try {
      await sql.unsafe(stmt);
      console.log(`  [${i + 1}/${statements.length}] OK`);
    } catch (err) {
      console.error(`  [${i + 1}/${statements.length}] FAILED: ${err instanceof Error ? err.message : String(err)}`);
      throw err;
    }
  }

  console.log("Schema applied successfully.");
  await sql.end();
}

main().catch((err) => {
  console.error("Schema application failed:", err);
  process.exit(1);
});
