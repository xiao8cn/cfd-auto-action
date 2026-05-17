import { randomUUID } from "node:crypto";
import type { AutomationSettings, SensitiveArtifactPolicy } from "@/lib/types";

export type SecurityRole = "viewer" | "operator" | "admin" | "system";
export type SecuritySource = "api" | "ui" | "worker" | "system";
export type SecurityCapability = "settings:write" | "artifact-policy:write" | "operator-action" | "worker:run";

export type SecurityContext = {
  operator: string;
  role: SecurityRole;
  source: SecuritySource;
};

export type SecurityAuditOutcome = "allowed" | "denied";

export type SecurityAuditEvent = {
  id: string;
  action: string;
  operator: string;
  role: SecurityRole;
  source: SecuritySource;
  resourceType: string;
  resourceId: string;
  outcome: SecurityAuditOutcome;
  summary: string;
  createdAt: string;
};

const roleSet = new Set<SecurityRole>(["viewer", "operator", "admin", "system"]);
const localAdminOperators = new Set(["local-operator", "local-admin", "system"]);

export function securityContextFromRequest(
  request: Request,
  input?: {
    operator?: string;
    role?: string;
    source?: SecuritySource;
  },
): SecurityContext {
  const operator = cleanText(
    request.headers.get("x-otacation-operator")
    || input?.operator
    || "local-operator",
  );
  const rawRole = cleanText(request.headers.get("x-otacation-role") || input?.role || "");
  const role = roleSet.has(rawRole as SecurityRole)
    ? rawRole as SecurityRole
    : localAdminOperators.has(operator) ? "admin" : "operator";

  return {
    operator,
    role,
    source: input?.source || "api",
  };
}

export function assertSecurityCapability(context: SecurityContext, capability: SecurityCapability) {
  if (capability === "settings:write" || capability === "artifact-policy:write") {
    if (context.role === "admin" || context.role === "system" || localAdminOperators.has(context.operator)) {
      return;
    }
    throw new Error(`${capability} requires admin role`);
  }

  if (capability === "worker:run") {
    if (context.role === "operator" || context.role === "admin" || context.role === "system") {
      return;
    }
    throw new Error(`${capability} requires operator role`);
  }
}

export function resolveSensitiveArtifactPolicy(settings: Pick<AutomationSettings, "sensitiveArtifactPolicy">): SensitiveArtifactPolicy {
  return settings.sensitiveArtifactPolicy;
}

export function createSecurityAuditEvent(input: {
  action: string;
  context: SecurityContext;
  resourceType: string;
  resourceId: string;
  outcome: SecurityAuditOutcome;
  summary: string;
  createdAt?: string;
}): SecurityAuditEvent {
  return {
    id: `security-audit-${randomUUID()}`,
    action: cleanText(input.action),
    operator: input.context.operator,
    role: input.context.role,
    source: input.context.source,
    resourceType: cleanText(input.resourceType),
    resourceId: cleanText(input.resourceId),
    outcome: input.outcome,
    summary: cleanText(input.summary),
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
}

function cleanText(value: string) {
  return value.trim().replace(/\s+/g, " ") || "local-operator";
}
