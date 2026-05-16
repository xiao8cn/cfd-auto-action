import { cleanupExpiredArtifacts } from "@/lib/store";
import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({
    cleanup: await cleanupExpiredArtifacts(),
  });
}
