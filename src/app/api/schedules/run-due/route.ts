import { createScheduledRunBatch } from "@/lib/store";
import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(await createScheduledRunBatch());
}
