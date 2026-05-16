import { openBrowserSessionWithPlaywright, prepareBrowserSessionOpen } from "@/lib/browser-session-takeover";
import { getBrowserSession, markBrowserSessionOpened } from "@/lib/store";
import { NextResponse } from "next/server";

type OpenBrowserSessionBody = {
  mode?: "prepare" | "playwright";
  headed?: boolean;
};

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as OpenBrowserSessionBody;
  const session = await getBrowserSession(id);
  if (!session) {
    return NextResponse.json({ error: "Browser session not found" }, { status: 404 });
  }

  const openResult = body.mode === "playwright"
    ? await openBrowserSessionWithPlaywright(session, { headed: body.headed })
    : await prepareBrowserSessionOpen(session);
  const browserSession = await markBrowserSessionOpened(openResult);

  return NextResponse.json({
    openResult,
    browserSession,
  });
}
