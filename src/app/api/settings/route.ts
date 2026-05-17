import {
  assertSecurityCapability,
  createSecurityAuditEvent,
  securityContextFromRequest,
} from "@/lib/security-context";
import { getAutomationSettings, recordSecurityAuditEvent, updateAutomationSettings } from "@/lib/store";
import type { AutomationSettingsPatch } from "@/lib/types";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ settings: await getAutomationSettings() });
}

export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => ({}))) as AutomationSettingsPatch;
  const context = securityContextFromRequest(request, {
    operator: body.updatedBy,
  });

  try {
    assertSecurityCapability(context, "settings:write");
    const settings = await updateAutomationSettings({
      ...body,
      updatedBy: context.operator,
    });
    const audit = await recordSecurityAuditEvent(createSecurityAuditEvent({
      action: body.sensitiveArtifactPolicy ? "settings.security-policy.update" : "settings.update",
      context,
      resourceType: "automation_settings",
      resourceId: "default",
      outcome: "allowed",
      summary: `Updated automation settings; sensitiveArtifactPolicy=${settings.sensitiveArtifactPolicy}.`,
    }));
    return NextResponse.json({ settings, securityAudit: audit });
  } catch (err) {
    await recordSecurityAuditEvent(createSecurityAuditEvent({
      action: body.sensitiveArtifactPolicy ? "settings.security-policy.update" : "settings.update",
      context,
      resourceType: "automation_settings",
      resourceId: "default",
      outcome: "denied",
      summary: err instanceof Error ? err.message : "Failed to update settings",
    })).catch(() => undefined);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update settings" },
      { status: 400 },
    );
  }
}
