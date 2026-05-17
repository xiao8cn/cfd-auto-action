import { describe, expect, it } from "vitest";
import {
  assertSecurityCapability,
  createSecurityAuditEvent,
  resolveSensitiveArtifactPolicy,
  securityContextFromRequest,
} from "@/lib/security-context";
import { DEFAULT_AUTOMATION_SETTINGS } from "@/lib/automation-settings";

describe("security context", () => {
  it("normalizes operator and role from request headers with safe defaults", () => {
    const context = securityContextFromRequest(new Request("http://127.0.0.1/api/settings", {
      headers: {
        "x-otacation-operator": " Analyst 1 ",
        "x-otacation-role": "admin",
      },
    }));

    expect(context).toMatchObject({
      operator: "Analyst 1",
      role: "admin",
      source: "api",
    });
  });

  it("allows local operator writes while preserving auditable role metadata", () => {
    expect(() => assertSecurityCapability({
      operator: "local-operator",
      role: "operator",
      source: "api",
    }, "settings:write")).not.toThrow();
    expect(() => assertSecurityCapability({
      operator: "viewer",
      role: "viewer",
      source: "api",
    }, "settings:write")).toThrow("requires admin");
  });

  it("resolves sensitive artifact policy from settings by default", () => {
    expect(resolveSensitiveArtifactPolicy({
      ...DEFAULT_AUTOMATION_SETTINGS,
      sensitiveArtifactPolicy: "redacted-only",
    })).toBe("redacted-only");
  });

  it("creates a compact audit event without raw payload data", () => {
    const event = createSecurityAuditEvent({
      action: "settings.update",
      context: {
        operator: "local-operator",
        role: "admin",
        source: "api",
      },
      resourceType: "automation_settings",
      resourceId: "default",
      outcome: "allowed",
      summary: "Updated settings.",
    });

    expect(event).toMatchObject({
      action: "settings.update",
      operator: "local-operator",
      role: "admin",
      outcome: "allowed",
    });
    expect(JSON.stringify(event)).not.toMatch(/password|secret|token/i);
  });
});
