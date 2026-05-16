import { updateChangeRecordDecision } from "@/lib/store";
import type { ChangeRecordDecision } from "@/lib/types";
import { NextResponse } from "next/server";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    decision?: ChangeRecordDecision;
    notes?: string;
  };

  if (!body.decision) {
    return NextResponse.json({ error: "decision is required" }, { status: 400 });
  }

  try {
    const change = await updateChangeRecordDecision(id, {
      decision: body.decision,
      notes: body.notes,
    });
    if (!change) {
      return NextResponse.json({ error: "Change record not found" }, { status: 404 });
    }

    return NextResponse.json({ change });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update change record" },
      { status: 400 },
    );
  }
}
