import { createScheduledRunBatchWithOptions, listSchedulerExecutions } from "@/lib/store";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ executions: await listSchedulerExecutions() });
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const body = (await request.json().catch(() => ({}))) as {
    force?: boolean;
    operator?: string;
  };

  return NextResponse.json(await createScheduledRunBatchWithOptions({
    force: body.force === true || url.searchParams.get("force") === "1",
    createdBy: body.operator || "scheduler",
  }));
}
