import { getAssistedObservationTemplate } from "@/lib/assisted-observation-template";
import { getBrokerById } from "@/lib/store";
import type { HumanTaskReason } from "@/lib/types";
import { NextResponse } from "next/server";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const broker = await getBrokerById(id);
  if (!broker) {
    return NextResponse.json({ error: "Broker not found" }, { status: 404 });
  }

  const reason = new URL(request.url).searchParams.get("reason") as HumanTaskReason | null;
  return NextResponse.json({
    template: getAssistedObservationTemplate({
      brokerId: broker.id,
      brokerName: broker.name,
      reason: reason ?? undefined,
    }),
  });
}
