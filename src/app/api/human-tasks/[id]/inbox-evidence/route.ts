import { NextResponse } from "next/server";
import { z } from "zod";
import { attachTestInboxEvidence } from "@/lib/store";

const bodySchema = z.object({
  operator: z.string().min(1).optional(),
  subject: z.string().min(1),
  text: z.string().default(""),
  html: z.string().default(""),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  try {
    const body = bodySchema.parse(await request.json().catch(() => ({})));
    const evidence = await attachTestInboxEvidence(id, {
      operator: body.operator,
      message: {
        subject: body.subject,
        text: body.text,
        html: body.html,
      },
    });

    if (!evidence) {
      return NextResponse.json({ error: "Human task not found" }, { status: 404 });
    }

    return NextResponse.json({ evidence });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to attach inbox evidence" },
      { status: 400 },
    );
  }
}
