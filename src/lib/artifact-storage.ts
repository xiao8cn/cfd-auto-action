import fs from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { Readable } from "node:stream";
import type { Artifact } from "@/lib/types";

export type ArtifactStorageConfig =
  | {
      driver: "file";
      root: string;
    }
  | {
      driver: "s3";
      bucket: string;
      endpoint: string;
      region: string;
      accessKeyId: string;
      secretAccessKey: string;
      forcePathStyle: boolean;
      prefix: string;
    };

export function storageConfigFromEnv(env = process.env): ArtifactStorageConfig {
  if (env.ARTIFACT_STORAGE_DRIVER === "s3") {
    return {
      driver: "s3",
      bucket: required(env.ARTIFACT_S3_BUCKET, "ARTIFACT_S3_BUCKET"),
      endpoint: required(env.ARTIFACT_S3_ENDPOINT, "ARTIFACT_S3_ENDPOINT"),
      region: env.ARTIFACT_S3_REGION || "us-east-1",
      accessKeyId: required(env.ARTIFACT_S3_ACCESS_KEY_ID, "ARTIFACT_S3_ACCESS_KEY_ID"),
      secretAccessKey: required(env.ARTIFACT_S3_SECRET_ACCESS_KEY, "ARTIFACT_S3_SECRET_ACCESS_KEY"),
      forcePathStyle: env.ARTIFACT_S3_FORCE_PATH_STYLE !== "false",
      prefix: trimSlashes(env.ARTIFACT_S3_PREFIX || "runs"),
    };
  }

  return {
    driver: "file",
    root: getArtifactRoot(env),
  };
}

export function getArtifactRoot(env = process.env) {
  const root = env.ARTIFACT_ROOT || "artifacts";
  return path.isAbsolute(root) ? root : path.join(/*turbopackIgnore: true*/ process.cwd(), root);
}

export function artifactObjectKey({
  runId,
  fileName,
  prefix = "runs",
}: {
  runId: string;
  fileName: string;
  prefix?: string;
}) {
  return [trimSlashes(prefix), safeSegment(runId), fileName.split(/[\\/]/g).map(safeSegment).join("/")].filter(Boolean).join("/");
}

export function parseS3ArtifactUri(uri: string): { bucket: string; key: string } | undefined {
  if (!uri.startsWith("s3://")) {
    return undefined;
  }

  const withoutScheme = uri.slice("s3://".length);
  const slash = withoutScheme.indexOf("/");
  if (slash <= 0 || slash === withoutScheme.length - 1) {
    return undefined;
  }

  return {
    bucket: withoutScheme.slice(0, slash),
    key: withoutScheme.slice(slash + 1),
  };
}

export function isViewableArtifact(artifact: Artifact) {
  return artifact.privacy !== "skipped-sensitive" && Boolean(artifact.uri);
}

export function resolveLocalArtifactPath(artifact: Artifact, config = storageConfigFromEnv()) {
  if (!isViewableArtifact(artifact) || !artifact.uri || artifact.uri.startsWith("s3://")) {
    return undefined;
  }
  if (config.driver !== "file") {
    return undefined;
  }

  const resolved = path.resolve(/*turbopackIgnore: true*/ artifact.uri);
  const relative = path.relative(config.root, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return undefined;
  }

  return resolved;
}

export async function storeArtifactFile(
  localPath: string,
  input: {
    runId: string;
    fileName?: string;
  },
  config = storageConfigFromEnv(),
): Promise<string> {
  if (config.driver === "file") {
    return localPath;
  }

  const key = artifactObjectKey({
    runId: input.runId,
    fileName: input.fileName || path.basename(localPath),
    prefix: config.prefix,
  });
  const client = createS3Client(config);
  await client.send(new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    Body: await fs.readFile(/*turbopackIgnore: true*/ localPath),
  }));
  return `s3://${config.bucket}/${key}`;
}

export async function readArtifactBytes(artifact: Artifact, config = storageConfigFromEnv()): Promise<Buffer | undefined> {
  if (!isViewableArtifact(artifact) || !artifact.uri) {
    return undefined;
  }

  const s3Uri = parseS3ArtifactUri(artifact.uri);
  if (s3Uri) {
    if (config.driver !== "s3" || config.bucket !== s3Uri.bucket) {
      return undefined;
    }
    const response = await createS3Client(config).send(new GetObjectCommand({
      Bucket: s3Uri.bucket,
      Key: s3Uri.key,
    }));
    return response.Body ? streamToBuffer(response.Body as Readable) : undefined;
  }

  const localPath = resolveLocalArtifactPath(artifact, config);
  return localPath ? fs.readFile(/*turbopackIgnore: true*/ localPath) : undefined;
}

export async function deleteArtifactObject(artifact: Artifact, config = storageConfigFromEnv()): Promise<"deleted" | "missing" | "not-viewable"> {
  if (!isViewableArtifact(artifact) || !artifact.uri) {
    return "not-viewable";
  }

  const s3Uri = parseS3ArtifactUri(artifact.uri);
  if (s3Uri) {
    if (config.driver !== "s3" || config.bucket !== s3Uri.bucket) {
      return "missing";
    }
    await createS3Client(config).send(new DeleteObjectCommand({
      Bucket: s3Uri.bucket,
      Key: s3Uri.key,
    }));
    return "deleted";
  }

  const localPath = resolveLocalArtifactPath(artifact, config);
  if (!localPath) {
    return "missing";
  }

  try {
    await fs.unlink(/*turbopackIgnore: true*/ localPath);
    return "deleted";
  } catch (err) {
    const code = typeof err === "object" && err && "code" in err ? String(err.code) : "";
    if (code === "ENOENT") {
      return "missing";
    }
    throw err;
  }
}

function createS3Client(config: Extract<ArtifactStorageConfig, { driver: "s3" }>) {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

async function streamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function required(value: string | undefined, name: string) {
  if (!value) {
    throw new Error(`${name} is required when ARTIFACT_STORAGE_DRIVER=s3`);
  }
  return value;
}

function safeSegment(value: string) {
  return value.trim().replace(/[^a-zA-Z0-9._=-]+/g, "-").replace(/^-+|-+$/g, "") || "artifact";
}

function trimSlashes(value: string) {
  return value.replace(/^\/+|\/+$/g, "");
}
