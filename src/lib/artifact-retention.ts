import type { Artifact } from "@/lib/types";

const dayMs = 24 * 60 * 60 * 1000;

export type ArtifactRetentionCleanupResult = {
  scanned: number;
  expired: number;
  filesDeleted: number;
  filesMissing: number;
  artifactsMarkedExpired: number;
  skippedSensitiveMetadata: number;
};

export function shouldExpireArtifact(
  artifact: Artifact,
  retentionDays: number,
  now = new Date(),
) {
  if (artifact.privacy === "skipped-sensitive" || !artifact.uri) {
    return false;
  }

  const createdAt = new Date(artifact.createdAt).getTime();
  if (!Number.isFinite(createdAt)) {
    return false;
  }

  const retentionMs = Math.max(1, Math.trunc(retentionDays)) * dayMs;
  return now.getTime() - createdAt >= retentionMs;
}

export function createEmptyArtifactRetentionCleanupResult(): ArtifactRetentionCleanupResult {
  return {
    scanned: 0,
    expired: 0,
    filesDeleted: 0,
    filesMissing: 0,
    artifactsMarkedExpired: 0,
    skippedSensitiveMetadata: 0,
  };
}
