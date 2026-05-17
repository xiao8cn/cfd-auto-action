import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { storeArtifactFile } from "@/lib/artifact-storage";
import { createArtifactPolicy } from "@/lib/privacy";
import type { Artifact, FlowStep, ResumeCheckpoint, SensitiveArtifactPolicy } from "@/lib/types";

export async function createAssistedResumeArtifacts(input: {
  checkpoint: ResumeCheckpoint;
  steps: FlowStep[];
  artifactRoot: string;
  createdAt?: string;
  sensitiveArtifactPolicy?: SensitiveArtifactPolicy;
}): Promise<Artifact[]> {
  const createdAt = input.createdAt ?? new Date().toISOString();
  const artifactDir = path.join(input.artifactRoot, input.checkpoint.runId, "assisted-screenshots");
  await fs.mkdir(artifactDir, { recursive: true });

  const artifacts: Artifact[] = [];
  for (const step of input.steps) {
    if (!isAssistedScreenshotStage(step.stage)) {
      continue;
    }

    const uri = path.join(artifactDir, `${step.stage}.png`);
    await fs.writeFile(uri, createPlaceholderPng(`${input.checkpoint.brokerId}:${input.checkpoint.runId}:${step.stage}`));
    const storedUri = await storeArtifactFile(uri, {
      runId: step.runId,
      fileName: `assisted-screenshots/${step.stage}.png`,
    });
    const artifact = createArtifactPolicy({
      runId: step.runId,
      stepId: step.id,
      kind: "screenshot",
      stage: step.stage,
      url: step.url,
      labels: step.detectedLabels,
      requestedUri: storedUri,
      sensitiveArtifactPolicy: input.sensitiveArtifactPolicy,
    });
    artifacts.push({
      ...artifact,
      createdAt,
    });
  }

  return artifacts;
}

function isAssistedScreenshotStage(stage: FlowStep["stage"]) {
  return ["profile", "suitability", "kyc", "poa", "deposit-gate"].includes(stage);
}

function createPlaceholderPng(seed: string) {
  const digest = crypto.createHash("sha256").update(seed).digest();
  const width = 8;
  const height = 8;
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(1 + width * 4);
    row[0] = 0;
    for (let x = 0; x < width; x += 1) {
      const offset = 1 + x * 4;
      const source = (x + y * width) % digest.length;
      row[offset] = digest[source];
      row[offset + 1] = digest[(source + 7) % digest.length];
      row[offset + 2] = digest[(source + 13) % digest.length];
      row[offset + 3] = 255;
    }
    rows.push(row);
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", Buffer.concat([
      uint32(width),
      uint32(height),
      Buffer.from([8, 6, 0, 0, 0]),
    ])),
    pngChunk("IDAT", zlib.deflateSync(Buffer.concat(rows))),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function pngChunk(type: string, data: Buffer) {
  const typeBytes = Buffer.from(type, "ascii");
  return Buffer.concat([
    uint32(data.length),
    typeBytes,
    data,
    uint32(crc32(Buffer.concat([typeBytes, data]))),
  ]);
}

function uint32(value: number) {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32BE(value >>> 0, 0);
  return buffer;
}

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
