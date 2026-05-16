import { getBrokerMatrix, getOperationalSummary, getSourceSnapshot, refreshBestBrokersSource } from "@/lib/store";
import type { RunMode } from "@/lib/types";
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
  const body = (await request.json().catch(() => ({}))) as {
    refresh?: boolean;
    targetLimit?: number;
    createBatchOnChanges?: boolean;
    mode?: RunMode;
    createdBy?: string;
  };
  let refresh;

  if (body.refresh) {
    refresh = await refreshBestBrokersSource({
      targetLimit: body.targetLimit,
      createBatchOnChanges: body.createBatchOnChanges,
      mode: body.mode,
      createdBy: body.createdBy,
    });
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
    refresh,
  });
}
