import { updateRunQueueItemGovernance } from "@/lib/store";
import { NextResponse } from "next/server";
import { z } from "zod";

const bodySchema = z.object({
  action: z.enum(["requeue", "retry-now", "cancel"]),
  operator: z.string().trim().min(1).optional(),
  notes: z.string().trim().optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  try {
    const body = await request.json().catch(() => ({}));
    const input = bodySchema.parse(body);
    const queueItem = await updateRunQueueItemGovernance(id, input);
    return NextResponse.json({ queueItem });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: message },
      { status: message.includes("not found") ? 404 : 400 },
    );
  }
}
