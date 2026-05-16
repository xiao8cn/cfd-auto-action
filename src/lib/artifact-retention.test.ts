import { describe, expect, it } from "vitest";
import { shouldExpireArtifact } from "@/lib/artifact-retention";
import type { Artifact } from "@/lib/types";

function artifact(patch: Partial<Artifact>): Artifact {
  return {
    id: "artifact-1",
    runId: "run-1",
    stepId: "step-1",
    kind: "screenshot",
    privacy: "non-sensitive",
    uri: "/tmp/artifacts/run-1/official-site.png",
    createdAt: "2026-04-01T00:00:00.000Z",
    retentionDays: 30,
    ...patch,
  };
}

describe("artifact retention", () => {
  it("expires non-sensitive artifacts older than the configured retention window", () => {
    expect(
      shouldExpireArtifact(
        artifact({ createdAt: "2026-04-01T00:00:00.000Z" }),
        30,
        new Date("2026-05-16T00:00:00.000Z"),
      ),
    ).toBe(true);
  });

  it("keeps non-sensitive artifacts inside the retention window", () => {
    expect(
      shouldExpireArtifact(
        artifact({ createdAt: "2026-05-01T00:00:00.000Z" }),
        30,
        new Date("2026-05-16T00:00:00.000Z"),
      ),
    ).toBe(false);
  });

  it("does not expire skipped sensitive metadata because no raw file exists", () => {
    expect(
      shouldExpireArtifact(
        artifact({
          privacy: "skipped-sensitive",
          uri: undefined,
          createdAt: "2026-01-01T00:00:00.000Z",
          retentionDays: 0,
        }),
        30,
        new Date("2026-05-16T00:00:00.000Z"),
      ),
    ).toBe(false);
  });
});
