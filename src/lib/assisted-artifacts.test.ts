import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createAssistedResumeArtifacts } from "@/lib/assisted-artifacts";
import type { FlowStep, ResumeCheckpoint } from "@/lib/types";

const checkpoint: ResumeCheckpoint = {
  id: "checkpoint-1",
  runId: "run-1",
  humanTaskId: "task-1",
  brokerId: "plus500",
  brokerName: "Plus500",
  resumeStage: "signup",
  status: "pending",
  browserSessionRef: "session-1",
  operator: "local-operator",
  createdAt: "2026-05-16T00:00:00.000Z",
  auditTrail: [],
};

function step(stage: FlowStep["stage"], sensitive = false): FlowStep {
  return {
    id: `run-1-${stage}`,
    runId: "run-1",
    stage,
    url: `session://session-1/${stage}`,
    status: "passed",
    startedAt: "2026-05-16T00:00:00.000Z",
    endedAt: "2026-05-16T00:00:00.000Z",
    detectedLabels: [stage],
    notes: "",
    sensitive,
  };
}

describe("assisted resume artifacts", () => {
  it("creates raw test screenshots for assisted KYC and POA stages", async () => {
    const artifactRoot = await fs.mkdtemp(path.join("/tmp/", "otacation-assisted-artifacts-"));
    const artifacts = await createAssistedResumeArtifacts({
      checkpoint,
      steps: [
        step("profile"),
        step("kyc", true),
        step("poa", true),
      ],
      artifactRoot,
      createdAt: "2026-05-16T00:00:00.000Z",
    });

    expect(artifacts.map((artifact) => artifact.stepId)).toEqual([
      "run-1-profile",
      "run-1-kyc",
      "run-1-poa",
    ]);
    expect(artifacts.find((artifact) => artifact.stepId === "run-1-kyc")).toMatchObject({
      kind: "screenshot",
      privacy: "sensitive-raw",
    });
    expect(artifacts.find((artifact) => artifact.stepId === "run-1-poa")).toMatchObject({
      kind: "screenshot",
      privacy: "sensitive-raw",
    });

    const pngBytes = await fs.readFile(artifacts[0].uri!);
    expect([...pngBytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  });

  it("honors redacted sensitive artifact policy for assisted KYC and POA stages", async () => {
    const artifactRoot = await fs.mkdtemp(path.join("/tmp/", "otacation-assisted-artifacts-policy-"));
    const artifacts = await createAssistedResumeArtifacts({
      checkpoint,
      steps: [
        step("profile"),
        step("kyc", true),
        step("poa", true),
      ],
      artifactRoot,
      sensitiveArtifactPolicy: "redacted-only",
      createdAt: "2026-05-16T00:00:00.000Z",
    });

    expect(artifacts.find((artifact) => artifact.stepId === "run-1-profile")).toMatchObject({
      privacy: "non-sensitive",
    });
    const kycArtifact = artifacts.find((artifact) => artifact.stepId === "run-1-kyc");
    const poaArtifact = artifacts.find((artifact) => artifact.stepId === "run-1-poa");
    expect(kycArtifact).toMatchObject({
      privacy: "skipped-sensitive",
    });
    expect(kycArtifact).not.toHaveProperty("uri");
    expect(poaArtifact).toMatchObject({
      privacy: "skipped-sensitive",
    });
    expect(poaArtifact).not.toHaveProperty("uri");
  });
});
