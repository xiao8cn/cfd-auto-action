import { listRuns, startLiveProbeRun, startMockRun } from "@/lib/store";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ runs: await listRuns() });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    brokerId?: string;
    brokerIds?: string[];
    mode?: "mock" | "live-probe";
  };
  const brokerIds = body.brokerIds ?? (body.brokerId ? [body.brokerId] : []);

  if (brokerIds.length === 0) {
    return NextResponse.json({ error: "brokerId or brokerIds is required" }, { status: 400 });
  }

  const startRun = body.mode === "live-probe" ? startLiveProbeRun : startMockRun;
  const started = await Promise.all(brokerIds.map((brokerId) => startRun(brokerId)));
  const missing = brokerIds.filter((_, index) => !started[index]);

  if (missing.length > 0) {
    return NextResponse.json({ error: "Unknown broker target", missing }, { status: 404 });
  }

  return NextResponse.json({ runs: started }, { status: 201 });
}
