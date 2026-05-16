import { getAutomationSettings, updateAutomationSettings } from "@/lib/store";
import type { AutomationSettingsPatch } from "@/lib/types";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ settings: await getAutomationSettings() });
}

export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => ({}))) as AutomationSettingsPatch;

  try {
    return NextResponse.json({ settings: await updateAutomationSettings(body) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update settings" },
      { status: 400 },
    );
  }
}
