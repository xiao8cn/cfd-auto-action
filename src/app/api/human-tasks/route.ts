import { listHumanTasks } from "@/lib/store";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ humanTasks: await listHumanTasks() });
}
