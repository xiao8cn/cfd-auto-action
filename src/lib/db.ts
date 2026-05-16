import postgres from "postgres";

let client: postgres.Sql | null = null;

export function getDb() {
  if (!client) {
    client = postgres(process.env.DATABASE_URL ?? "postgres://otacation:otacation@localhost:5432/otacation", {
      max: 5,
    });
  }

  return client;
}
