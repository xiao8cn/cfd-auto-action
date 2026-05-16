import postgres from "postgres";
import { seedDatabase } from "@/lib/seed";

let client: postgres.Sql | null = null;
let seedPromise: Promise<{ seeded: boolean }> | null = null;

export function getDb() {
  if (!client) {
    client = postgres(process.env.DATABASE_URL ?? "postgres://otacation:otacation@localhost:5432/otacation", {
      max: 5,
    });
  }

  if (!seedPromise) {
    seedPromise = seedDatabase(client).catch((err) => {
      seedPromise = null;
      console.error("Seed failed:", err);
      throw err;
    });
  }

  return client;
}

export async function waitForInitialSeed() {
  const sql = getDb();
  if (seedPromise) {
    await seedPromise;
  }
  return sql;
}

export async function closeDb() {
  if (!client) {
    return;
  }

  const current = client;
  client = null;
  seedPromise = null;
  await current.end({ timeout: 5 });
}
