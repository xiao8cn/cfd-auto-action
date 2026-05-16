import { getRunnerWorkerHealth } from "@/lib/store";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    return NextResponse.json({ worker: await getRunnerWorkerHealth() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to load worker health" },
      { status: 500 },
    );
  }
}
