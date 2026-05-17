import { NextResponse } from "next/server";
import { z } from "zod";
import { importTestInboxEvidenceForTask } from "@/lib/store";

const bodySchema = z.object({
  operator: z.string().trim().min(1).optional(),
  sourcePath: z.string().trim().min(1).optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  try {
    const body = bodySchema.parse(await request.json().catch(() => ({})));
    const result = await importTestInboxEvidenceForTask(id, body);

    if (result.status === "task-not-found") {
      return NextResponse.json({ error: "Human task not found", status: result.status }, { status: 404 });
    }
    if (result.status === "no-source" || result.status === "no-match") {
      return NextResponse.json(result, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to import inbox evidence" },
      { status: 400 },
    );
  }
}
