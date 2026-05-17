import {
  closeBrowserSessionTakeover,
  getBrowserSessionTakeoverStatus,
} from "@/lib/browser-session-takeover";
import { createSecurityAuditEvent, securityContextFromRequest } from "@/lib/security-context";
import {
  getBrowserSession,
  markBrowserSessionTakeoverClosed,
  recordSecurityAuditEvent,
} from "@/lib/store";
import { NextResponse } from "next/server";

type CloseTakeoverBody = {
  saveStorageState?: boolean;
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; takeoverId: string }> },
) {
  const { id, takeoverId } = await context.params;
  const session = await getBrowserSession(id);
  if (!session) {
    return NextResponse.json({ error: "Browser session not found" }, { status: 404 });
  }

  return NextResponse.json({
    browserSession: session,
    takeover: getBrowserSessionTakeoverStatus(takeoverId),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; takeoverId: string }> },
) {
  const { id, takeoverId } = await context.params;
  const body = (await request.json().catch(() => ({}))) as CloseTakeoverBody;
  const securityContext = securityContextFromRequest(request);
  const session = await getBrowserSession(id);
  if (!session) {
    return NextResponse.json({ error: "Browser session not found" }, { status: 404 });
  }

  const closeResult = await closeBrowserSessionTakeover(takeoverId, session, {
    saveStorageState: body.saveStorageState,
    operator: securityContext.operator,
  });
  const browserSession = closeResult.closed
    ? await markBrowserSessionTakeoverClosed(id, closeResult)
    : session;
  const securityAudit = await recordSecurityAuditEvent(createSecurityAuditEvent({
    action: "browser-session.close",
    context: securityContext,
    resourceType: "browser-session",
    resourceId: id,
    outcome: closeResult.closed ? "allowed" : "denied",
    summary: closeResult.auditMessage,
  }));

  return NextResponse.json(
    {
      closeResult,
      browserSession,
      securityAudit,
    },
    { status: closeResult.closed ? 200 : 404 },
  );
}
