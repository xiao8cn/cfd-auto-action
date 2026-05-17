import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  getBrowserSession: vi.fn(),
  markBrowserSessionExpired: vi.fn(async (id, auditMessage) => ({
    id,
    status: "expired",
    auditTrail: [auditMessage],
  })),
  markBrowserSessionOpened: vi.fn(async (openResult) => ({
    id: openResult.sessionId,
    status: openResult.status,
    auditTrail: [openResult.auditMessage],
  })),
  recordSecurityAuditEvent: vi.fn(async (event) => event),
}));

vi.mock("@/lib/browser-session-takeover", async () => {
  class BrowserSessionLifecycleError extends Error {
    reason: string;
    statusCode: number;

    constructor(message: string, reason: string, statusCode: number) {
      super(message);
      this.name = "BrowserSessionLifecycleError";
      this.reason = reason;
      this.statusCode = statusCode;
    }
  }

  return {
    BrowserSessionLifecycleError,
    openBrowserSessionWithPlaywright: vi.fn(),
    prepareBrowserSessionOpen: vi.fn(async (session, options) => {
      if (session.id === "expired-session") {
        throw new BrowserSessionLifecycleError("Browser session expired", "expired", 409);
      }
      return {
        sessionId: session.id,
        mode: "prepare",
        status: "operator-active",
        handoffUrl: session.handoffUrl,
        storageStatePath: session.storageStatePath,
        auditMessage: `Browser handoff prepared by ${options.operator}.`,
      };
    }),
  };
});

describe("browser session open API", () => {
  it("passes request operator into the handoff audit trail", async () => {
    const store = await import("@/lib/store");
    vi.mocked(store.getBrowserSession).mockResolvedValueOnce({
      id: "active-session",
      handoffUrl: "https://www.plus500.com/",
      storageStatePath: "/tmp/storage-state.json",
    } as never);

    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://127.0.0.1/api/browser-sessions/active-session/open", {
        method: "POST",
        headers: {
          "x-otacation-operator": "analyst-1",
          "x-otacation-role": "operator",
        },
        body: JSON.stringify({ mode: "prepare" }),
      }),
      { params: Promise.resolve({ id: "active-session" }) },
    );

    expect(response.status).toBe(200);
    expect(store.markBrowserSessionOpened).toHaveBeenCalledWith(expect.objectContaining({
      auditMessage: expect.stringContaining("analyst-1"),
    }));
    expect(store.recordSecurityAuditEvent).toHaveBeenCalledWith(expect.objectContaining({
      action: "browser-session.open",
      operator: "analyst-1",
      outcome: "allowed",
    }));
  });

  it("expires stale sessions and returns 409 instead of opening them", async () => {
    const store = await import("@/lib/store");
    vi.mocked(store.getBrowserSession).mockResolvedValueOnce({
      id: "expired-session",
      handoffUrl: "https://www.plus500.com/",
      storageStatePath: "/tmp/storage-state.json",
    } as never);

    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://127.0.0.1/api/browser-sessions/expired-session/open", {
        method: "POST",
        headers: {
          "x-otacation-operator": "analyst-1",
          "x-otacation-role": "operator",
        },
        body: JSON.stringify({ mode: "prepare" }),
      }),
      { params: Promise.resolve({ id: "expired-session" }) },
    );

    expect(response.status).toBe(409);
    expect(store.markBrowserSessionExpired).toHaveBeenCalledWith(
      "expired-session",
      expect.stringContaining("analyst-1"),
    );
    expect(store.recordSecurityAuditEvent).toHaveBeenCalledWith(expect.objectContaining({
      action: "browser-session.open",
      operator: "analyst-1",
      outcome: "denied",
    }));
  });
});
