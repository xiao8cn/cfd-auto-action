import { completeHumanTask } from "@/lib/store";
import { NextResponse } from "next/server";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { operator?: string; notes?: string };
  const result = await completeHumanTask(id, body.operator, body.notes);

  if (!result) {
    return NextResponse.json({ error: "Human task not found" }, { status: 404 });
  }

  return NextResponse.json(result);
}
