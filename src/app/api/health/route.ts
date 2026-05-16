import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { getArtifactRoot } from "@/lib/artifact-access";
import { DEFAULT_AUTOMATION_SETTINGS } from "@/lib/automation-settings";
import { buildOperationalHealth } from "@/lib/operational-health";
import { getAutomationSettings, listBrokerTargets } from "@/lib/store";

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("deep") !== "1") {
    return NextResponse.json({ status: "ok" });
  }

  let databaseOk = false;
  let artifactRootWritable = false;
  let targetCount = 0;
  let enabledTargetCount = 0;
  let settings = DEFAULT_AUTOMATION_SETTINGS;

  try {
    settings = await getAutomationSettings();
    const targets = await listBrokerTargets();
    targetCount = targets.length;
    enabledTargetCount = targets.filter((target) => target.enabled).length;
    databaseOk = true;
  } catch {
    databaseOk = false;
  }

  try {
    artifactRootWritable = await isArtifactRootWritable();
  } catch {
    artifactRootWritable = false;
  }

  const health = buildOperationalHealth({
    databaseOk,
    artifactRootWritable,
    targetCount,
    enabledTargetCount,
    settings,
  });

  return NextResponse.json(health, {
    status: health.status === "fail" ? 503 : 200,
  });
}

async function isArtifactRootWritable() {
  const root = getArtifactRoot();
  await fs.mkdir(root, { recursive: true });
  const probePath = path.join(root, `.health-${Date.now()}.tmp`);
  await fs.writeFile(probePath, "ok", "utf8");
  await fs.unlink(probePath);
  return true;
}

export function HEAD() {
  return NextResponse.json({ status: "ok" });
}
