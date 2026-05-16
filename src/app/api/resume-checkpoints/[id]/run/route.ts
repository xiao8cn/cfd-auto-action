import { consumeResumeCheckpoint } from "@/lib/store";
import { NextResponse } from "next/server";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  try {
    const result = await consumeResumeCheckpoint(id);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: message },
      { status: message.includes("already consumed") ? 409 : message.includes("not found") ? 404 : 500 },
    );
  }
}
