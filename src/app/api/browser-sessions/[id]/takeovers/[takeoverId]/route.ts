import {
  closeBrowserSessionTakeover,
  getBrowserSessionTakeoverStatus,
} from "@/lib/browser-session-takeover";
import {
  getBrowserSession,
  markBrowserSessionTakeoverClosed,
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
  const session = await getBrowserSession(id);
  if (!session) {
    return NextResponse.json({ error: "Browser session not found" }, { status: 404 });
  }

  const closeResult = await closeBrowserSessionTakeover(takeoverId, session, {
    saveStorageState: body.saveStorageState,
  });
  const browserSession = closeResult.closed
    ? await markBrowserSessionTakeoverClosed(id, closeResult)
    : session;

  return NextResponse.json(
    {
      closeResult,
      browserSession,
    },
    { status: closeResult.closed ? 200 : 404 },
  );
}
