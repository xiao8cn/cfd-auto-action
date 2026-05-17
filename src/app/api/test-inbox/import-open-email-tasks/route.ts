import { NextResponse } from "next/server";
import { z } from "zod";
import { createSecurityAuditEvent, securityContextFromRequest } from "@/lib/security-context";
import { importTestInboxEvidenceForOpenEmailTasks, recordSecurityAuditEvent } from "@/lib/store";

const bodySchema = z.object({
  operator: z.string().trim().min(1).optional(),
  sourcePath: z.string().trim().min(1).optional(),
});

export async function POST(request: Request) {
  try {
    const body = bodySchema.parse(await request.json().catch(() => ({})));
    const securityContext = securityContextFromRequest(request, { operator: body.operator });
    const operator = securityContext.operator;
    const result = await importTestInboxEvidenceForOpenEmailTasks({
      operator,
      sourcePath: body.sourcePath,
    });
    const securityAudit = await recordSecurityAuditEvent(createSecurityAuditEvent({
      action: "test-inbox.import-open-email-tasks",
      context: securityContext,
      resourceType: "test-inbox",
      resourceId: body.sourcePath ?? "env:TEST_INBOX_JSONL",
      outcome: result.status === "completed" ? "allowed" : "denied",
      summary: result.status === "completed"
        ? `${operator} imported ${result.imported.length} inbox evidence item(s) for open email tasks.`
        : `${operator} could not import inbox evidence because no authorized source was configured.`,
    }));

    return NextResponse.json(
      {
        ...result,
        securityAudit,
      },
      { status: result.status === "completed" ? 200 : 404 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to import open email task evidence" },
      { status: 400 },
    );
  }
}
