import fs from "node:fs/promises";
import { artifactContentType, resolveArtifactPath } from "@/lib/artifact-access";
import { getArtifactById } from "@/lib/store";
import { NextResponse } from "next/server";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const artifact = await getArtifactById(id);

  if (!artifact) {
    return NextResponse.json({ error: "Artifact not found" }, { status: 404 });
  }

  const resolvedPath = resolveArtifactPath(artifact);
  if (!resolvedPath) {
    return NextResponse.json({ error: "Artifact is not viewable" }, { status: 403 });
  }

  try {
    const body = await fs.readFile(resolvedPath);
    return new NextResponse(body, {
      headers: {
        "content-type": artifactContentType(artifact),
        "cache-control": "private, max-age=60",
      },
    });
  } catch {
    return NextResponse.json({ error: "Artifact file missing" }, { status: 404 });
  }
}
