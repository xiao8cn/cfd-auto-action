import type { BrowserSession, FlowStage, HumanTask } from "@/lib/types";

type BrowserSessionOptions = {
  handoffUrl: string;
  pausedStage: FlowStage;
  createdAt?: string;
  ttlHours?: number;
  rootDir?: string;
};

export function createBrowserSessionForTask(
  task: HumanTask,
  options: BrowserSessionOptions,
): BrowserSession {
  const createdAt = options.createdAt ?? new Date().toISOString();
  const ttlHours = options.ttlHours ?? 12;
  const expiresAt = new Date(new Date(createdAt).getTime() + ttlHours * 60 * 60 * 1000).toISOString();
  const rootDir = options.rootDir ?? process.env.BROWSER_SESSION_ROOT ?? "browser-sessions";
  const contextPath = joinSessionPath(rootDir, task.runId, task.browserSessionRef);

  return {
    id: task.browserSessionRef,
    runId: task.runId,
    humanTaskId: task.id,
    brokerId: task.brokerId,
    brokerName: task.brokerName,
    status: "handoff-required",
    pausedStage: options.pausedStage,
    handoffUrl: options.handoffUrl,
    storageStatePath: joinSessionPath(contextPath, "storage-state.json"),
    contextPath,
    createdAt,
    updatedAt: createdAt,
    expiresAt,
    lastKnownUrl: options.handoffUrl,
    takeoverInstructions:
      "Use the same authorized browser session to complete the checkpoint. Do not bypass Cloudflare, CAPTCHA, slider, email, MFA, liveness, KYC, or POA controls.",
    auditTrail: [
      `Browser handoff prepared for ${task.reason} at ${options.handoffUrl}.`,
      "Session metadata only; sensitive identity or POA materials must not be stored.",
    ],
  };
}

function joinSessionPath(...parts: string[]) {
  const joined = parts
    .filter(Boolean)
    .join("/")
    .replace(/\/{2,}/g, "/");
  return parts[0]?.startsWith("/") && !joined.startsWith("/") ? `/${joined}` : joined;
}
