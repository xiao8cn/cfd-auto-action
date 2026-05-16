import { createRunBatch, listRunBatches } from "@/lib/store";
import type { RunMode } from "@/lib/types";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ batches: await listRunBatches() });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    brokerIds?: string[];
    mode?: RunMode;
    createdBy?: string;
  };

  if (!body.brokerIds || body.brokerIds.length === 0) {
    return NextResponse.json({ error: "brokerIds is required" }, { status: 400 });
  }

  try {
    const result = await createRunBatch({
      name: body.name,
      brokerIds: body.brokerIds,
      mode: body.mode ?? "mock",
      createdBy: body.createdBy ?? "local-operator",
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: message },
      { status: message.includes("Unknown broker target") ? 404 : 500 },
    );
  }
}
