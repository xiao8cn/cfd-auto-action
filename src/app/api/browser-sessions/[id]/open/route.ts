import {
  BrowserSessionLifecycleError,
  openBrowserSessionWithPlaywright,
  prepareBrowserSessionOpen,
} from "@/lib/browser-session-takeover";
import { createSecurityAuditEvent, securityContextFromRequest } from "@/lib/security-context";
import {
  getBrowserSession,
  markBrowserSessionExpired,
  markBrowserSessionOpened,
  recordSecurityAuditEvent,
} from "@/lib/store";
import { NextResponse } from "next/server";

type OpenBrowserSessionBody = {
  mode?: "prepare" | "playwright";
  headed?: boolean;
};

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as OpenBrowserSessionBody;
  const securityContext = securityContextFromRequest(request);
  const session = await getBrowserSession(id);
  if (!session) {
    return NextResponse.json({ error: "Browser session not found" }, { status: 404 });
  }

  try {
    const openResult = body.mode === "playwright"
      ? await openBrowserSessionWithPlaywright(session, { headed: body.headed, operator: securityContext.operator })
      : await prepareBrowserSessionOpen(session, { operator: securityContext.operator });
    const browserSession = await markBrowserSessionOpened(openResult);
    const securityAudit = await recordSecurityAuditEvent(createSecurityAuditEvent({
      action: "browser-session.open",
      context: securityContext,
      resourceType: "browser-session",
      resourceId: id,
      outcome: "allowed",
      summary: `${securityContext.operator} opened browser session ${id} with ${openResult.mode}.`,
    }));

    return NextResponse.json({
      openResult,
      browserSession,
      securityAudit,
    });
  } catch (err) {
    if (err instanceof BrowserSessionLifecycleError) {
      const auditMessage = `Browser handoff open denied for ${securityContext.operator}: ${err.message}`;
      const browserSession = err.reason === "expired"
        ? await markBrowserSessionExpired(id, auditMessage)
        : session;
      const securityAudit = await recordSecurityAuditEvent(createSecurityAuditEvent({
        action: "browser-session.open",
        context: securityContext,
        resourceType: "browser-session",
        resourceId: id,
        outcome: "denied",
        summary: auditMessage,
      }));

      return NextResponse.json(
        {
          error: err.message,
          reason: err.reason,
          browserSession,
          securityAudit,
        },
        { status: err.statusCode },
      );
    }

    throw err;
  }
}
