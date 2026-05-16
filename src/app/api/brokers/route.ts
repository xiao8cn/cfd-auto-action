import { fetchBestBrokersSnapshot } from "@/lib/bestbrokers";
import { getBrokerMatrix, getOperationalSummary, getSourceSnapshot, replaceSourceSnapshot } from "@/lib/store";
import { NextResponse } from "next/server";

export async function GET() {
  const [source, summary, matrix] = await Promise.all([
    getSourceSnapshot(),
    getOperationalSummary(),
    getBrokerMatrix(),
  ]);
  return NextResponse.json({
    source,
    summary,
    matrix,
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { refresh?: boolean; topN?: number };

  if (body.refresh) {
    const snapshot = await fetchBestBrokersSnapshot(body.topN ?? 20);
    await replaceSourceSnapshot(snapshot);
  }

  const [source, summary, matrix] = await Promise.all([
    getSourceSnapshot(),
    getOperationalSummary(),
    getBrokerMatrix(),
  ]);
  return NextResponse.json({
    source,
    summary,
    matrix,
  });
}
