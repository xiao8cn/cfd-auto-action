import postgres from "postgres";
import { seedDatabase } from "@/lib/seed";

let client: postgres.Sql | null = null;
let seeded = false;

export function getDb() {
  if (!client) {
    client = postgres(process.env.DATABASE_URL ?? "postgres://otacation:otacation@localhost:5432/otacation", {
      max: 5,
    });
  }

  if (!seeded) {
    seeded = true;
    seedDatabase(client).catch((err) => console.error("Seed failed:", err));
  }

  return client;
}
