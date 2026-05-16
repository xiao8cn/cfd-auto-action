import type { ChangeRecordDecision } from "@/lib/types";

const supportedDecisions = new Set<ChangeRecordDecision>([
  "new",
  "accepted",
  "ignored",
  "needs-follow-up",
]);

export function applyChangeRecordDecision({
  decision,
  notes,
}: {
  decision: ChangeRecordDecision;
  notes?: string;
}) {
  if (!supportedDecisions.has(decision)) {
    throw new Error(`Unsupported change record decision: ${decision}`);
  }

  return {
    analystDecision: decision,
    notes: typeof notes === "string" && notes.trim() ? notes.trim() : undefined,
  };
}
