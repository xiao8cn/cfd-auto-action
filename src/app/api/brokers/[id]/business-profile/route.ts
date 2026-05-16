import { summarizeBusinessProfile } from "@/lib/business-profile";
import { getBrokerBusinessProfile } from "@/lib/store";
import { NextResponse } from "next/server";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const profile = await getBrokerBusinessProfile(id);

  if (!profile) {
    return NextResponse.json({ error: "Broker target not found" }, { status: 404 });
  }

  return NextResponse.json({
    ...profile,
    currentRequirements: summarizeBusinessProfile(profile.businessSnapshots),
  });
}
