import { getBrowserSession } from "@/lib/store";
import { NextResponse } from "next/server";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const session = await getBrowserSession(id);
  if (!session) {
    return NextResponse.json({ error: "Browser session not found" }, { status: 404 });
  }

  return NextResponse.json({ browserSession: session });
}
