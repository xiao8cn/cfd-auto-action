import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createBrowserSessionForTask } from "@/lib/browser-session";
import { persistBrowserSessionFiles } from "@/lib/browser-session-files";
import type { HumanTask } from "@/lib/types";

describe("browser session handoff", () => {
  it("creates an auditable handoff session for a human task", () => {
    const task: HumanTask = {
      id: "task-run-plus500-1",
      runId: "run-plus500-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      reason: "captcha",
      browserSessionRef: "pw-session-run-plus500-1",
      instructions: "Complete the defensive verification manually.",
      status: "open",
      createdAt: "2026-05-16T10:00:00.000Z",
      auditTrail: ["Runner paused at captcha."],
    };

    const session = createBrowserSessionForTask(task, {
      handoffUrl: "https://www.plus500.com/",
      pausedStage: "official-site",
      createdAt: "2026-05-16T10:00:00.000Z",
      rootDir: "/tmp/otacation-browser-sessions",
    });

    expect(session).toMatchObject({
      id: "pw-session-run-plus500-1",
      runId: "run-plus500-1",
      humanTaskId: "task-run-plus500-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      status: "handoff-required",
      handoffUrl: "https://www.plus500.com/",
      pausedStage: "official-site",
    });
    expect(session.storageStatePath).toContain("run-plus500-1");
    expect(session.expiresAt).toBe("2026-05-16T22:00:00.000Z");
    expect(session.takeoverInstructions).toContain("Do not bypass");
  });

  it("persists storage state and a manifest for later assisted resume", async () => {
    const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "otacation-session-"));
    const task: HumanTask = {
      id: "task-run-plus500-2",
      runId: "run-plus500-2",
      brokerId: "plus500",
      brokerName: "Plus500",
      reason: "manual-review",
      browserSessionRef: "pw-session-run-plus500-2",
      instructions: "Review the captured official-site artifact.",
      status: "open",
      createdAt: "2026-05-16T10:00:00.000Z",
      auditTrail: ["Runner paused for manual review."],
    };
    const session = createBrowserSessionForTask(task, {
      handoffUrl: "https://www.plus500.com/",
      pausedStage: "official-site",
      createdAt: "2026-05-16T10:00:00.000Z",
      rootDir,
    });

    const persisted = await persistBrowserSessionFiles(session, {
      cookies: [{ name: "locale", value: "en", domain: "plus500.com", path: "/", expires: -1, httpOnly: false, secure: true, sameSite: "Lax" }],
      origins: [],
    });

    await expect(fs.stat(persisted.storageStatePath)).resolves.toMatchObject({ isFile: expect.any(Function) });
    const manifest = JSON.parse(await fs.readFile(path.join(persisted.contextPath, "manifest.json"), "utf8")) as {
      id: string;
      storageStatePath: string;
    };
    expect(manifest.id).toBe(session.id);
    expect(manifest.storageStatePath).toBe(session.storageStatePath);
    await expect(fs.readFile(persisted.storageStatePath, "utf8")).resolves.toContain("locale");
    expect(persisted.auditTrail.at(-1)).toContain("Storage state saved");
  });
});
