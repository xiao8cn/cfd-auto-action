import { describe, expect, it } from "vitest";
import { parseLiveProbeArgs, summarizeLiveProbeResult } from "@/runner/live-probe";
import type { MaterializedLiveProbe } from "@/lib/types";

describe("live probe runner CLI", () => {
  it("parses broker ids from argv", () => {
    expect(parseLiveProbeArgs(["node", "live-probe.ts", "plus500", "fusion-markets"])).toEqual({
      brokerIds: ["plus500", "fusion-markets"],
    });
  });

  it("summarizes run, tasks, and browser sessions for operator handoff", () => {
    const materialized = {
      run: {
        id: "run-plus500-1",
        brokerId: "plus500",
        brokerName: "Plus500",
        startedAt: "2026-05-17T10:00:00.000Z",
        status: "paused",
        environment: "local-dev",
        summary: "Signup preflight ready for assisted continuation.",
      },
      steps: [
        {
          id: "step-signup",
          runId: "run-plus500-1",
          stage: "signup",
          url: "https://app.plus500.com/register",
          status: "paused",
          startedAt: "2026-05-17T10:00:00.000Z",
          detectedLabels: ["signup-preflight:reached"],
          notes: "Ready for assisted continuation.",
          sensitive: false,
        },
      ],
      artifacts: [],
      humanTasks: [
        {
          id: "task-run-plus500-1",
          runId: "run-plus500-1",
          brokerId: "plus500",
          brokerName: "Plus500",
          reason: "manual-review",
          browserSessionRef: "pw-session-run-plus500-1",
          instructions: "Continue from the discovered signup entry.",
          status: "open",
          createdAt: "2026-05-17T10:00:00.000Z",
          auditTrail: [],
        },
      ],
      browserSessions: [
        {
          id: "pw-session-run-plus500-1",
          runId: "run-plus500-1",
          humanTaskId: "task-run-plus500-1",
          brokerId: "plus500",
          brokerName: "Plus500",
          status: "handoff-required",
          pausedStage: "signup",
          handoffUrl: "https://app.plus500.com/register",
          storageStatePath: "/tmp/storage-state.json",
          contextPath: "/tmp/context",
          createdAt: "2026-05-17T10:00:00.000Z",
          updatedAt: "2026-05-17T10:00:00.000Z",
          expiresAt: "2026-05-17T22:00:00.000Z",
          takeoverInstructions: "Do not bypass defensive checks.",
          auditTrail: [],
        },
      ],
    } satisfies MaterializedLiveProbe;

    expect(summarizeLiveProbeResult(materialized)).toEqual({
      runId: "run-plus500-1",
      brokerId: "plus500",
      brokerName: "Plus500",
      status: "paused",
      summary: "Signup preflight ready for assisted continuation.",
      steps: [
        {
          stage: "signup",
          status: "paused",
          url: "https://app.plus500.com/register",
          labels: ["signup-preflight:reached"],
        },
      ],
      humanTasks: [
        {
          id: "task-run-plus500-1",
          reason: "manual-review",
          status: "open",
          browserSessionRef: "pw-session-run-plus500-1",
        },
      ],
      browserSessions: [
        {
          id: "pw-session-run-plus500-1",
          pausedStage: "signup",
          handoffUrl: "https://app.plus500.com/register",
          storageStatePath: "/tmp/storage-state.json",
        },
      ],
      nextActions: [
        "Open /tasks or /runs/run-plus500-1 to continue the browser handoff.",
        "Do not bypass Cloudflare, CAPTCHA, slider, email, MFA, liveness, KYC, or POA checkpoints.",
        "Close the takeover to generate an observation draft, then save it as assisted observation evidence.",
      ],
    });
  });
});
