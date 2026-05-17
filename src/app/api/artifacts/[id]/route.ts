import { artifactContentType, evaluateArtifactAccess } from "@/lib/artifact-access";
import { readArtifactBytes } from "@/lib/artifact-storage";
import { createSecurityAuditEvent, securityContextFromRequest } from "@/lib/security-context";
import { getArtifactById, getAutomationSettings, recordSecurityAuditEvent } from "@/lib/store";
import { NextResponse } from "next/server";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const securityContext = securityContextFromRequest(request);
  const artifact = await getArtifactById(id);

  if (!artifact) {
    await recordSecurityAuditEvent(createSecurityAuditEvent({
      action: "artifact.read",
      context: securityContext,
      resourceType: "artifact",
      resourceId: id,
      outcome: "denied",
      summary: `Artifact ${id} was not found.`,
    }));
    return NextResponse.json({ error: "Artifact not found" }, { status: 404 });
  }

  const settings = await getAutomationSettings();
  const decision = evaluateArtifactAccess({
    artifact,
    context: securityContext,
    sensitiveArtifactPolicy: settings.sensitiveArtifactPolicy,
  });
  if (!decision.allowed) {
    await recordSecurityAuditEvent(createSecurityAuditEvent({
      action: "artifact.read",
      context: securityContext,
      resourceType: "artifact",
      resourceId: id,
      outcome: "denied",
      summary: decision.summary,
    }));
    return NextResponse.json({ error: decision.summary, reason: decision.reason }, { status: decision.status });
  }

  try {
    const body = await readArtifactBytes(artifact);
    if (!body) {
      await recordSecurityAuditEvent(createSecurityAuditEvent({
        action: "artifact.read",
        context: securityContext,
        resourceType: "artifact",
        resourceId: id,
        outcome: "denied",
        summary: `Artifact ${id} object was missing or not readable.`,
      }));
      return NextResponse.json({ error: "Artifact is not viewable" }, { status: 403 });
    }
    await recordSecurityAuditEvent(createSecurityAuditEvent({
      action: "artifact.read",
      context: securityContext,
      resourceType: "artifact",
      resourceId: id,
      outcome: "allowed",
      summary: decision.summary,
    }));
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "content-type": artifactContentType(artifact),
        "cache-control": "private, max-age=60",
      },
    });
  } catch {
    await recordSecurityAuditEvent(createSecurityAuditEvent({
      action: "artifact.read",
      context: securityContext,
      resourceType: "artifact",
      resourceId: id,
      outcome: "denied",
      summary: `Artifact ${id} file or object was missing.`,
    }));
    return NextResponse.json({ error: "Artifact file missing" }, { status: 404 });
  }
}
