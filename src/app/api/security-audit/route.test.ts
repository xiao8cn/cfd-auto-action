import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  listSecurityAuditEvents: vi.fn(async () => ([
    {
      id: "security-audit-1",
      action: "settings.update",
      operator: "local-operator",
      role: "admin",
      source: "api",
      resourceType: "automation_settings",
      resourceId: "default",
      outcome: "allowed",
      summary: "Updated settings.",
      createdAt: "2026-05-17T00:00:00.000Z",
    },
  ])),
}));

describe("security audit API", () => {
  it("returns recent security audit events", async () => {
    const { GET } = await import("./route");

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      events: [
        {
          id: "security-audit-1",
          action: "settings.update",
          outcome: "allowed",
        },
      ],
    });
  });
});
