import { updateVisualDiffDecision } from "@/lib/store";
import { NextResponse } from "next/server";
import { z } from "zod";

const bodySchema = z.object({
  decision: z.enum(["new", "accepted", "ignored", "needs-follow-up"]),
  operator: z.string().min(1).optional(),
  notes: z.string().optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ artifactId: string }> }) {
  const { artifactId } = await context.params;
  const body = bodySchema.parse(await request.json());
  const decision = await updateVisualDiffDecision({
    artifactId,
    decision: body.decision,
    operator: body.operator,
    notes: body.notes,
  });

  return NextResponse.json({ decision });
}
