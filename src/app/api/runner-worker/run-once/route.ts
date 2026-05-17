import { NextResponse } from "next/server";
import { z } from "zod";
import { runDueQueueItems } from "@/lib/store";

const bodySchema = z.object({
  limit: z.number().int().min(1).max(20).optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const input = bodySchema.parse(body);
    const result = await runDueQueueItems({
      limit: input.limit ?? 3,
      triggerType: "api",
      operator: "local-operator",
      recoverStaleRunning: true,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to run worker" },
      { status: 400 },
    );
  }
}
