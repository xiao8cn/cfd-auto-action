import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({
  getArtifactById: vi.fn(),
  getAutomationSettings: vi.fn(async () => ({
    sensitiveArtifactPolicy: "allow-raw-test-only",
  })),
  recordSecurityAuditEvent: vi.fn(async (event) => event),
}));

vi.mock("@/lib/artifact-storage", () => ({
  readArtifactBytes: vi.fn(async () => Buffer.from("artifact-bytes")),
}));

describe("artifact access API", () => {
  it("audits allowed artifact reads", async () => {
    const store = await import("@/lib/store");
    vi.mocked(store.getArtifactById).mockResolvedValueOnce({
      id: "artifact-1",
      runId: "run-1",
      stepId: "step-1",
      kind: "console-log",
      privacy: "non-sensitive",
      uri: "/tmp/artifacts/run-1/log.json",
      createdAt: "2026-05-16T00:00:00.000Z",
      retentionDays: 30,
    } as never);
    const { GET } = await import("./route");

    const response = await GET(
      new Request("http://127.0.0.1/api/artifacts/artifact-1", {
        headers: {
          "x-otacation-operator": "analyst-1",
          "x-otacation-role": "operator",
        },
      }),
      { params: Promise.resolve({ id: "artifact-1" }) },
    );

    expect(response.status).toBe(200);
    expect(store.recordSecurityAuditEvent).toHaveBeenCalledWith(expect.objectContaining({
      action: "artifact.read",
      operator: "analyst-1",
      outcome: "allowed",
      resourceId: "artifact-1",
    }));
  });

  it("denies viewer access to sensitive raw artifacts and records audit", async () => {
    const store = await import("@/lib/store");
    vi.mocked(store.getArtifactById).mockResolvedValueOnce({
      id: "artifact-sensitive",
      runId: "run-1",
      stepId: "step-kyc",
      kind: "screenshot",
      privacy: "sensitive-raw",
      uri: "/tmp/artifacts/run-1/kyc.png",
      createdAt: "2026-05-16T00:00:00.000Z",
      retentionDays: 30,
    } as never);
    const { GET } = await import("./route");

    const response = await GET(
      new Request("http://127.0.0.1/api/artifacts/artifact-sensitive", {
        headers: {
          "x-otacation-operator": "read-only-user",
          "x-otacation-role": "viewer",
        },
      }),
      { params: Promise.resolve({ id: "artifact-sensitive" }) },
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.reason).toBe("role-denied");
    expect(store.recordSecurityAuditEvent).toHaveBeenCalledWith(expect.objectContaining({
      action: "artifact.read",
      operator: "read-only-user",
      outcome: "denied",
      resourceId: "artifact-sensitive",
    }));
  });
});
