import { fetchBestBrokersSnapshot } from "@/lib/bestbrokers";
import { getBrokerMatrix, getOperationalSummary, getSourceSnapshot, replaceSourceSnapshot } from "@/lib/store";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    source: getSourceSnapshot(),
    summary: getOperationalSummary(),
    matrix: getBrokerMatrix(),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { refresh?: boolean; topN?: number };

  if (body.refresh) {
    const snapshot = await fetchBestBrokersSnapshot(body.topN ?? 20);
    replaceSourceSnapshot(snapshot);
  }

  return NextResponse.json({
    source: getSourceSnapshot(),
    summary: getOperationalSummary(),
    matrix: getBrokerMatrix(),
  });
}
