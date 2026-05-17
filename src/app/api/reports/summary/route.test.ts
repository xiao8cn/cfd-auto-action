import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  getAutomationReport: vi.fn(async () => ({
    generatedAt: "2026-05-16T10:00:00.000Z",
    title: "Broker Automation Operational Report",
    coverage: {
      sourceStatus: "live",
      sourceCapturedAt: "2026-05-16T10:00:00.000Z",
      targets: 11,
      enabledTargets: 11,
      runs: 2,
      pausedRuns: 1,
      openHumanTasks: 1,
      changes: 3,
    },
    profileQuality: {
      total: 11,
      profileHit: 10,
      genericFallback: 1,
      manualReview: 0,
      defensivePause: 0,
      notRun: 0,
      maintenanceNeeded: 1,
    },
    businessChanges: { high: 1, medium: 0, low: 0, open: 1 },
    screenshotDiffs: { total: 2, sensitiveRaw: 1, high: 0, medium: 2, low: 0 },
    visualReview: { accepted: 1, ignored: 0, needsFollowUp: 1, new: 0 },
    inboxEvidence: {
      total: 2,
      emailBlockers: 1,
      emailBlockersWithEvidence: 1,
      emailBlockersMissingEvidence: 0,
    },
    signupPreflight: {
      total: 2,
      reached: 1,
      blocked: 1,
      navigationFailed: 0,
      manualReview: 1,
      samePageHandoff: 1,
      defensiveCheckpoints: {
        slider: 1,
      },
    },
    blockers: [],
    highlights: ["Plus500: KYC document requirement changed"],
    markdown: "# Broker Automation Operational Report\n\n- Plus500: KYC document requirement changed",
  })),
}));

describe("summary report API", () => {
  it("returns report JSON by default", async () => {
    const { GET } = await import("./route");

    const response = await GET(new Request("http://127.0.0.1/api/reports/summary"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.report.title).toBe("Broker Automation Operational Report");
    expect(body.report.screenshotDiffs.sensitiveRaw).toBe(1);
  });

  it("returns markdown when requested", async () => {
    const { GET } = await import("./route");

    const response = await GET(new Request("http://127.0.0.1/api/reports/summary?format=markdown"));
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(body).toContain("# Broker Automation Operational Report");
  });

  it("returns CSV when requested", async () => {
    const { GET } = await import("./route");

    const response = await GET(new Request("http://127.0.0.1/api/reports/summary?format=csv"));
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(response.headers.get("content-disposition")).toContain("broker-automation-report.csv");
    expect(body).toContain("metric,value");
    expect(body).toContain("coverage.targets,11");
    expect(body).toContain("screenshot_diffs.sensitive_raw,1");
    expect(body).toContain("visual_review.needs_follow_up,1");
    expect(body).toContain("inbox_evidence.email_blockers_with_evidence,1");
    expect(body).toContain("signup_preflight.blocked,1");
    expect(body).toContain("signup_preflight.same_page_handoff,1");
  });
});
