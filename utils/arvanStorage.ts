import crypto from "crypto";

const DEFAULT_REGION = "ir-central1";
const DEFAULT_SEGMENT_TTL_SEC = 600;
const FETCH_TIMEOUT_MS = 10_000;

interface BucketConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

interface StorageConfig extends BucketConfig {
  segmentUrlTtlSeconds: number;
}

interface PublicStorageConfig extends BucketConfig {
  baseUrl: string;
  mediaPrefix: string;
}

function getStorageConfig(): StorageConfig {
  const endpoint = process.env.STORAGE_ENDPOINT?.trim().replace(/\/+$/, "");
  const bucket = process.env.STORAGE_BUCKET?.trim();
  const accessKeyId = process.env.STORAGE_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.STORAGE_SECRET_ACCESS_KEY?.trim();
  const region = process.env.STORAGE_REGION?.trim() || DEFAULT_REGION;

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error("Arvan S3 storage environment variables are not configured");
  }

  const rawTtl = process.env.STORAGE_SEGMENT_URL_TTL_SECONDS;
  const parsedTtl = rawTtl ? Number(rawTtl) : DEFAULT_SEGMENT_TTL_SEC;
  const segmentUrlTtlSeconds =
    Number.isInteger(parsedTtl) && parsedTtl > 0
      ? parsedTtl
      : DEFAULT_SEGMENT_TTL_SEC;

  return {
    endpoint,
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    segmentUrlTtlSeconds,
  };
}

function getPublicStorageConfig(): PublicStorageConfig {
  const endpoint = (
    process.env.PUBLIC_STORAGE_ENDPOINT || process.env.STORAGE_ENDPOINT
  )
    ?.trim()
    .replace(/\/+$/, "");
  const bucket = process.env.PUBLIC_STORAGE_BUCKET?.trim();
  const accessKeyId = process.env.STORAGE_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.STORAGE_SECRET_ACCESS_KEY?.trim();
  const region =
    process.env.PUBLIC_STORAGE_REGION?.trim() ||
    process.env.STORAGE_REGION?.trim() ||
    DEFAULT_REGION;

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Arvan S3 public storage environment variables are not configured",
    );
  }

  const baseUrl =
    process.env.PUBLIC_STORAGE_BASE_URL?.trim().replace(/\/+$/, "") ||
    `${endpoint}/${encodeRfc3986(bucket)}`;
  const rawPrefix = (process.env.PUBLIC_STORAGE_MEDIA_PREFIX || "media")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  const mediaPrefix = rawPrefix || "media";

  return {
    endpoint,
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    baseUrl,
    mediaPrefix,
  };
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeObjectKey(objectKey: string): string {
  const trimmed = objectKey.replace(/^\/+/, "");
  if (!trimmed) {
    throw new Error("Object key must not be empty");
  }
  return trimmed.split("/").map(encodeRfc3986).join("/");
}

function sha256Hex(data: string | Buffer | Uint8Array): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function deriveSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, "s3");
  return hmacSha256(kService, "aws4_request");
}

function formatAmzDate(now: Date): { amzDate: string; dateStamp: string } {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

function buildPresignedUrl(
  cfg: BucketConfig,
  method: "GET" | "PUT",
  objectKey: string,
  expiresIn: number,
  now: Date,
  signedHeaderEntries: Array<[string, string]>,
): string {
  const encodedKey = encodeObjectKey(objectKey);
  const baseUrl = new URL(cfg.endpoint);
  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  const canonicalUri = `${basePath}/${encodeRfc3986(cfg.bucket)}/${encodedKey}`;

  const { amzDate, dateStamp } = formatAmzDate(now);
  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;

  const sortedHeaders = [
    ...signedHeaderEntries.map(([k, v]) => [k.toLowerCase(), v.trim()] as [string, string]),
    ["host", baseUrl.host] as [string, string],
  ].sort(([a], [b]) => a.localeCompare(b));

  const signedHeaders = sortedHeaders.map(([k]) => k).join(";");
  const canonicalHeaders = sortedHeaders.map(([k, v]) => `${k}:${v}\n`).join("");

  const queryParams: Array<[string, string]> = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${cfg.accessKeyId}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expiresIn)],
    ["X-Amz-SignedHeaders", signedHeaders],
  ];

  const canonicalQuery = queryParams
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join("&");

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = deriveSigningKey(cfg.secretAccessKey, dateStamp, cfg.region);
  const signature = hmacSha256(signingKey, stringToSign).toString("hex");

  return `${baseUrl.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

/**
 * Creates a path-style AWS SigV4 pre-signed GET URL for an object in the
 * private Arvan S3 bucket.
 */
export function createPresignedGetUrl(
  objectKey: string,
  ttlSec?: number,
  now = new Date(),
): string {
  const cfg = getStorageConfig();
  const expiresIn =
    ttlSec !== undefined && Number.isInteger(ttlSec) && ttlSec > 0
      ? ttlSec
      : cfg.segmentUrlTtlSeconds;

  return buildPresignedUrl(cfg, "GET", objectKey, expiresIn, now, []);
}

/**
 * Creates a path-style AWS SigV4 pre-signed PUT URL for uploading raw master
 * videos directly to the private Arvan S3 bucket.
 */
export function createPresignedPutUrl(
  objectKey: string,
  contentType: string,
  ttlSec = 900,
  now = new Date(),
): string {
  const expiresIn = Number.isInteger(ttlSec) && ttlSec > 0 ? ttlSec : 900;
  return buildPresignedUrl(getStorageConfig(), "PUT", objectKey, expiresIn, now, [
    ["content-type", contentType],
  ]);
}

/**
 * Returns the configured key prefix for public marketing media (default "media").
 */
export function getPublicMediaPrefix(): string {
  return getPublicStorageConfig().mediaPrefix;
}

/**
 * Builds the permanent, non-presigned public URL for an object in the public
 * Arvan S3 bucket (`worldkarate-content`).
 */
export function getPublicObjectUrl(objectKey: string): string {
  const cfg = getPublicStorageConfig();
  return `${cfg.baseUrl}/${encodeObjectKey(objectKey)}`;
}

/**
 * Creates a path-style AWS SigV4 pre-signed PUT URL for uploading public media
 * directly from the browser to the public Arvan S3 bucket (`worldkarate-content`).
 */
export function createPublicPresignedPutUrl(
  objectKey: string,
  contentType: string,
  ttlSec = 900,
  now = new Date(),
): string {
  const expiresIn = Number.isInteger(ttlSec) && ttlSec > 0 ? ttlSec : 900;
  return buildPresignedUrl(
    getPublicStorageConfig(),
    "PUT",
    objectKey,
    expiresIn,
    now,
    [["content-type", contentType]],
  );
}

async function signedPrivateRequest(
  method: "GET" | "PUT",
  objectKey: string,
  options?: {
    body?: Buffer | Uint8Array;
    contentType?: string;
    timeoutMs?: number;
  },
): Promise<Response> {
  const cfg = getStorageConfig();
  const encodedKey = encodeObjectKey(objectKey);
  const baseUrl = new URL(cfg.endpoint);
  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  const canonicalUri = `${basePath}/${encodeRfc3986(cfg.bucket)}/${encodedKey}`;

  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const payload = options?.body ?? "";
  const payloadHash = sha256Hex(payload);
  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;

  const canonicalHeaders =
    `host:${baseUrl.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = deriveSigningKey(cfg.secretAccessKey, dateStamp, cfg.region);
  const signature = hmacSha256(signingKey, stringToSign).toString("hex");
  const authorization =
    `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers: Record<string, string> = {
    "x-amz-date": amzDate,
    "x-amz-content-sha256": payloadHash,
    Authorization: authorization,
  };
  if (options?.contentType) {
    headers["Content-Type"] = options.contentType;
  }

  return fetch(`${baseUrl.origin}${canonicalUri}`, {
    method,
    headers,
    ...(options?.body !== undefined ? { body: Buffer.from(options.body) } : {}),
    signal: AbortSignal.timeout(options?.timeoutMs ?? FETCH_TIMEOUT_MS),
  });
}

/**
 * Fetches a UTF-8 text object (such as master.m3u8) from the private Arvan S3
 * bucket using SigV4 Authorization headers. Returns null when not found (404).
 */
export async function getPrivateObjectText(
  objectKey: string,
): Promise<string | null> {
  const res = await signedPrivateRequest("GET", objectKey);
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`Arvan S3 GET ${objectKey} failed with HTTP ${res.status}`);
  }

  return res.text();
}

/**
 * Downloads a binary object (such as a raw master video) from the private
 * Arvan S3 bucket. Returns null when not found (404).
 */
export async function getPrivateObjectBuffer(
  objectKey: string,
  timeoutMs = 120_000,
): Promise<Buffer | null> {
  const res = await signedPrivateRequest("GET", objectKey, { timeoutMs });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`Arvan S3 GET ${objectKey} failed with HTTP ${res.status}`);
  }

  return Buffer.from(await res.arrayBuffer());
}

/**
 * Uploads a binary or text object (such as encrypted HLS segments or manifests)
 * to the private Arvan S3 bucket using SigV4 Authorization headers.
 */
export async function putPrivateObject(
  objectKey: string,
  body: Buffer | Uint8Array,
  contentType: string,
  timeoutMs = 120_000,
): Promise<void> {
  const res = await signedPrivateRequest("PUT", objectKey, {
    body,
    contentType,
    timeoutMs,
  });
  if (!res.ok) {
    throw new Error(`Arvan S3 PUT ${objectKey} failed with HTTP ${res.status}`);
  }
}

export interface RewriteManifestOptions {
  assetPrefix: string;
  keyUri: string;
  signSegmentUrl?: (objectKey: string) => string;
}

/**
 * Rewrites a stored HLS playlist by replacing __KEY_URI__ with the authenticated
 * key endpoint and signing every relative .ts segment line with a pre-signed URL.
 */
export function rewriteHlsManifest(
  rawManifest: string,
  options: RewriteManifestOptions,
): string {
  const normalizedPrefix = options.assetPrefix.trim().replace(/^\/+|\/+$/g, "");
  if (
    !normalizedPrefix ||
    normalizedPrefix.split("/").some((seg) => seg === "." || seg === "..")
  ) {
    throw new Error("Invalid lesson assetPrefix");
  }

  const signer = options.signSegmentUrl ?? ((key: string) => createPresignedGetUrl(key));
  const lines = rawManifest.split(/\r?\n/);

  return lines
    .map((line) => {
      const withKey = line.split("__KEY_URI__").join(options.keyUri);
      const trimmed = withKey.trim();

      if (!trimmed || trimmed.startsWith("#")) {
        return withKey;
      }

      if (
        trimmed.startsWith("/") ||
        /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) ||
        trimmed
          .split("/")
          .some((seg) => seg === "" || seg === "." || seg === "..")
      ) {
        throw new Error(`Unsafe HLS segment reference: ${trimmed}`);
      }

      return signer(`${normalizedPrefix}/${trimmed}`);
    })
    .join("\n");
}
