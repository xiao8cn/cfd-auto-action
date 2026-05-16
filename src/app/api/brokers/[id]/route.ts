import { updateBrokerTargetAudit } from "@/lib/store";
import type { TargetAuditStatus } from "@/lib/types";
import { NextResponse } from "next/server";

const auditStatuses = new Set<TargetAuditStatus>(["pending", "confirmed", "needs-review"]);

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    enabled?: boolean;
    canonicalUrl?: string;
    jurisdictions?: string[];
    auditStatus?: TargetAuditStatus;
    auditNotes?: string;
    riskNotes?: string;
  };

  if (body.auditStatus && !auditStatuses.has(body.auditStatus)) {
    return NextResponse.json({ error: "Invalid auditStatus" }, { status: 400 });
  }

  const target = await updateBrokerTargetAudit(id, body);
  if (!target) {
    return NextResponse.json({ error: "Broker target not found" }, { status: 404 });
  }

  return NextResponse.json({ broker: target });
}
