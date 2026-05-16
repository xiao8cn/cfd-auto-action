import { updateBusinessDiffDecision } from "@/lib/store";
import type { BusinessDiffDecision } from "@/lib/types";
import { NextResponse } from "next/server";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    decision?: BusinessDiffDecision;
    notes?: string;
  };

  if (!body.decision) {
    return NextResponse.json({ error: "decision is required" }, { status: 400 });
  }

  const businessDiff = await updateBusinessDiffDecision(id, {
    decision: body.decision,
    notes: body.notes,
  });

  if (!businessDiff) {
    return NextResponse.json({ error: "Business diff not found" }, { status: 404 });
  }

  return NextResponse.json({ businessDiff });
}
