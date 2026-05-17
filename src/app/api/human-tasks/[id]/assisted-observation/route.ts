import { NextResponse } from "next/server";
import { z } from "zod";
import { attachAssistedObservation } from "@/lib/store";

const listSchema = z.array(z.string().trim().min(1)).optional();

const bodySchema = z.object({
  operator: z.string().trim().min(1).optional(),
  stage: z.enum(["source-monitor", "official-site", "signup", "email-verification", "profile", "suitability", "kyc", "poa", "deposit-gate"]),
  url: z.string().trim().min(1),
  requiredFields: listSchema,
  optionalFields: listSchema,
  documentsRequested: listSchema,
  countryRestrictions: listSchema,
  accountTypeOptions: listSchema,
  suitabilityQuestions: listSchema,
  depositGateState: z.enum(["not-reached", "before-kyc", "after-kyc", "after-poa", "unknown"]).optional(),
  pageText: z.string().trim().optional(),
  fieldHints: listSchema,
  detectedLabels: listSchema,
  manualBlockerReason: z.string().trim().optional(),
  operatorNotes: z.string().trim().optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  try {
    const body = bodySchema.parse(await request.json().catch(() => ({})));
    const observation = await attachAssistedObservation(id, body);

    if (!observation) {
      return NextResponse.json({ error: "Human task not found" }, { status: 404 });
    }

    return NextResponse.json({ observation });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to attach assisted observation" },
      { status: 400 },
    );
  }
}
