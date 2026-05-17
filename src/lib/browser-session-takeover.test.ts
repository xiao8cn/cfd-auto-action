import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BrowserSessionLifecycleError,
  closeBrowserSessionTakeover,
  createTakeoverObservationDraft,
  getBrowserSessionTakeoverStatus,
  prepareBrowserSessionOpen,
} from "@/lib/browser-session-takeover";
import type { BrowserSession } from "@/lib/types";

describe("browser session takeover", () => {
  it("prepares an operator handoff only when storage state exists", async () => {
    const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "otacation-takeover-"));
    const storageStatePath = path.join(rootDir, "storage-state.json");
    await fs.writeFile(storageStatePath, JSON.stringify({ cookies: [], origins: [] }), "utf8");

    const session: BrowserSession = {
      id: "pw-session-run-plus500-1",
      runId: "run-plus500-1",
      humanTaskId: "task-run-plus500-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      status: "handoff-required",
      pausedStage: "official-site",
      handoffUrl: "https://www.plus500.com/",
      storageStatePath,
      contextPath: rootDir,
      createdAt: "2026-05-16T10:00:00.000Z",
      updatedAt: "2026-05-16T10:00:00.000Z",
      expiresAt: "2026-05-16T22:00:00.000Z",
      lastKnownUrl: "https://www.plus500.com/",
      takeoverInstructions: "Do not bypass defensive checks.",
      auditTrail: [],
    };

    await expect(prepareBrowserSessionOpen(session, { now: new Date("2026-05-16T10:05:00.000Z") })).resolves.toMatchObject({
      sessionId: session.id,
      mode: "prepare",
      status: "operator-active",
      handoffUrl: session.handoffUrl,
      storageStatePath,
      auditMessage: expect.stringContaining("prepared"),
    });
  });

  it("rejects expired handoff sessions before exposing storage state", async () => {
    const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "otacation-expired-takeover-"));
    const storageStatePath = path.join(rootDir, "storage-state.json");
    await fs.writeFile(storageStatePath, JSON.stringify({ cookies: [], origins: [] }), "utf8");

    const session: BrowserSession = {
      id: "pw-session-expired",
      runId: "run-expired",
      humanTaskId: "task-expired",
      brokerId: "plus500",
      brokerName: "Plus500",
      status: "handoff-required",
      pausedStage: "official-site",
      handoffUrl: "https://www.plus500.com/",
      storageStatePath,
      contextPath: rootDir,
      createdAt: "2026-05-16T10:00:00.000Z",
      updatedAt: "2026-05-16T10:00:00.000Z",
      expiresAt: "2026-05-16T10:30:00.000Z",
      lastKnownUrl: "https://www.plus500.com/",
      takeoverInstructions: "Do not bypass defensive checks.",
      auditTrail: [],
    };

    await expect(
      prepareBrowserSessionOpen(session, {
        operator: "analyst-1",
        now: new Date("2026-05-16T10:31:00.000Z"),
      }),
    ).rejects.toMatchObject({
      name: "BrowserSessionLifecycleError",
      reason: "expired",
      statusCode: 409,
    } satisfies Partial<BrowserSessionLifecycleError>);
  });

  it("includes the operator in handoff audit messages", async () => {
    const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "otacation-operator-takeover-"));
    const storageStatePath = path.join(rootDir, "storage-state.json");
    await fs.writeFile(storageStatePath, JSON.stringify({ cookies: [], origins: [] }), "utf8");

    const session: BrowserSession = {
      id: "pw-session-operator",
      runId: "run-operator",
      humanTaskId: "task-operator",
      brokerId: "plus500",
      brokerName: "Plus500",
      status: "handoff-required",
      pausedStage: "official-site",
      handoffUrl: "https://www.plus500.com/",
      storageStatePath,
      contextPath: rootDir,
      createdAt: "2026-05-16T10:00:00.000Z",
      updatedAt: "2026-05-16T10:00:00.000Z",
      expiresAt: "2026-05-16T22:00:00.000Z",
      lastKnownUrl: "https://www.plus500.com/",
      takeoverInstructions: "Do not bypass defensive checks.",
      auditTrail: [],
    };

    await expect(prepareBrowserSessionOpen(session, {
      operator: "analyst-1",
      now: new Date("2026-05-16T10:05:00.000Z"),
    })).resolves.toMatchObject({
      auditMessage: expect.stringContaining("analyst-1"),
    });
  });

  it("rejects missing storage state instead of opening a broken handoff", async () => {
    const session = {
      id: "missing-session",
      storageStatePath: "/tmp/does-not-exist/storage-state.json",
    } as BrowserSession;

    await expect(prepareBrowserSessionOpen(session)).rejects.toThrow("Storage state not found");
  });

  it("reports inactive takeover ids without throwing", () => {
    expect(getBrowserSessionTakeoverStatus("takeover-missing")).toEqual({
      takeoverId: "takeover-missing",
      active: false,
    });
  });

  it("returns a closed=false result for missing takeover ids", async () => {
    await expect(closeBrowserSessionTakeover("takeover-missing")).resolves.toMatchObject({
      takeoverId: "takeover-missing",
      closed: false,
      status: "operator-active",
      storageStateSaved: false,
      auditMessage: expect.stringContaining("not active"),
    });
  });

  it("creates a non-sensitive assisted observation draft from the current takeover page", async () => {
    const session = {
      brokerId: "plus500",
      brokerName: "Plus500",
    } as BrowserSession;
    const page = {
      url: () => "https://app.plus500.com/account/questionnaire",
      title: async () => "Appropriateness questionnaire",
      locator: (selector: string) => {
        if (selector === "body") {
          return {
            innerText: async () => "CFD experience financial knowledge source of funds risk acknowledgement",
          };
        }

        return {
          evaluateAll: async () => ["CFD experience", "Financial knowledge", "Source of funds"],
        };
      },
    };

    await expect(createTakeoverObservationDraft(page as never, session)).resolves.toMatchObject({
      brokerId: "plus500",
      brokerName: "Plus500",
      currentUrl: "https://app.plus500.com/account/questionnaire",
      suggestedStage: "suitability",
      sensitivity: "non-sensitive",
      fieldHints: ["CFD experience", "Financial knowledge", "Source of funds"],
      detectedLabels: expect.arrayContaining([
        "deep-flow-stage:suitability",
        "broker-stage:plus500:suitability",
        "suitability-question:source of funds",
      ]),
      snapshotJson: {
        requiredFields: expect.arrayContaining(["cfd experience", "financial knowledge", "source of funds"]),
        suitabilityQuestions: expect.arrayContaining(["source of funds"]),
      },
    });

    const draft = await createTakeoverObservationDraft(page as never, session);
    expect(JSON.stringify(draft)).not.toContain("risk acknowledgement");
  });
});
