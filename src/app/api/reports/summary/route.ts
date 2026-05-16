import { getAutomationReport } from "@/lib/store";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const report = await getAutomationReport();
  const format = new URL(request.url).searchParams.get("format");

  if (format === "markdown") {
    return new Response(report.markdown, {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
      },
    });
  }

  return NextResponse.json({ report });
}
