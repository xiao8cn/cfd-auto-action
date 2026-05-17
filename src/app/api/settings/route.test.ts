import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  getAutomationSettings: vi.fn(async () => ({ id: "default" })),
  updateAutomationSettings: vi.fn(async (patch) => ({
    id: "default",
    sensitiveArtifactPolicy: patch.sensitiveArtifactPolicy ?? "allow-raw-test-only",
  })),
  recordSecurityAuditEvent: vi.fn(async (event) => event),
}));

describe("settings API security audit", () => {
  it("updates settings with request security context and records audit", async () => {
    const store = await import("@/lib/store");
    const { PATCH } = await import("./route");

    const response = await PATCH(new Request("http://127.0.0.1/api/settings", {
      method: "PATCH",
      headers: {
        "x-otacation-operator": "analyst-admin",
        "x-otacation-role": "admin",
      },
      body: JSON.stringify({
        sensitiveArtifactPolicy: "redacted-only",
        defaultRunMode: "live-probe",
        scheduleCron: "30 6 * * *",
        updatedBy: "ignored-body-operator",
      }),
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      settings: {
        sensitiveArtifactPolicy: "redacted-only",
      },
      securityAudit: {
        operator: "analyst-admin",
        action: "settings.security-policy.update",
        outcome: "allowed",
      },
    });
    expect(store.updateAutomationSettings).toHaveBeenCalledWith({
      sensitiveArtifactPolicy: "redacted-only",
      defaultRunMode: "live-probe",
      scheduleCron: "30 6 * * *",
      updatedBy: "analyst-admin",
    });
  });

  it("denies viewer setting writes and records denied audit", async () => {
    const store = await import("@/lib/store");
    const { PATCH } = await import("./route");

    const response = await PATCH(new Request("http://127.0.0.1/api/settings", {
      method: "PATCH",
      headers: {
        "x-otacation-operator": "read-only-user",
        "x-otacation-role": "viewer",
      },
      body: JSON.stringify({ sensitiveArtifactPolicy: "skip-raw" }),
    }));

    expect(response.status).toBe(400);
    expect(store.recordSecurityAuditEvent).toHaveBeenCalledWith(expect.objectContaining({
      operator: "read-only-user",
      outcome: "denied",
    }));
  });
});
