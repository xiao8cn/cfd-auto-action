import fs from "node:fs/promises";
import path from "node:path";
import type { BrowserSession } from "@/lib/types";

type BrowserStorageState = {
  cookies: unknown[];
  origins: unknown[];
};

export async function persistBrowserSessionFiles(
  session: BrowserSession,
  storageState: BrowserStorageState,
): Promise<BrowserSession> {
  await fs.mkdir(session.contextPath, { recursive: true });
  await fs.writeFile(session.storageStatePath, JSON.stringify(storageState, null, 2), "utf8");

  const persisted: BrowserSession = {
    ...session,
    updatedAt: new Date().toISOString(),
    auditTrail: [
      ...session.auditTrail,
      `Storage state saved to ${session.storageStatePath}.`,
    ],
  };
  await fs.writeFile(
    path.join(session.contextPath, "manifest.json"),
    JSON.stringify({
      ...persisted,
      storageState,
    }, null, 2),
    "utf8",
  );

  return persisted;
}
