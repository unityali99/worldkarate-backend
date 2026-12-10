"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPresignedGetUrl = createPresignedGetUrl;
exports.createPresignedPutUrl = createPresignedPutUrl;
exports.getPublicMediaPrefix = getPublicMediaPrefix;
exports.getPublicObjectUrl = getPublicObjectUrl;
exports.createPublicPresignedPutUrl = createPublicPresignedPutUrl;
exports.getPrivateObjectText = getPrivateObjectText;
exports.getPrivateObjectBuffer = getPrivateObjectBuffer;
exports.putPrivateObject = putPrivateObject;
exports.rewriteHlsManifest = rewriteHlsManifest;
const crypto_1 = __importDefault(require("crypto"));
const DEFAULT_REGION = "ir-central1";
const DEFAULT_SEGMENT_TTL_SEC = 600;
const FETCH_TIMEOUT_MS = 10000;
function getStorageConfig() {
    var _a, _b, _c, _d, _e;
    const endpoint = (_a = process.env.STORAGE_ENDPOINT) === null || _a === void 0 ? void 0 : _a.trim().replace(/\/+$/, "");
    const bucket = (_b = process.env.STORAGE_BUCKET) === null || _b === void 0 ? void 0 : _b.trim();
    const accessKeyId = (_c = process.env.STORAGE_ACCESS_KEY_ID) === null || _c === void 0 ? void 0 : _c.trim();
    const secretAccessKey = (_d = process.env.STORAGE_SECRET_ACCESS_KEY) === null || _d === void 0 ? void 0 : _d.trim();
    const region = ((_e = process.env.STORAGE_REGION) === null || _e === void 0 ? void 0 : _e.trim()) || DEFAULT_REGION;
    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
        throw new Error("Arvan S3 storage environment variables are not configured");
    }
    const rawTtl = process.env.STORAGE_SEGMENT_URL_TTL_SECONDS;
    const parsedTtl = rawTtl ? Number(rawTtl) : DEFAULT_SEGMENT_TTL_SEC;
    const segmentUrlTtlSeconds = Number.isInteger(parsedTtl) && parsedTtl > 0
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
function getPublicStorageConfig() {
    var _a, _b, _c, _d, _e, _f, _g;
    const endpoint = (_a = (process.env.PUBLIC_STORAGE_ENDPOINT || process.env.STORAGE_ENDPOINT)) === null || _a === void 0 ? void 0 : _a.trim().replace(/\/+$/, "");
    const bucket = (_b = process.env.PUBLIC_STORAGE_BUCKET) === null || _b === void 0 ? void 0 : _b.trim();
    const accessKeyId = (_c = process.env.STORAGE_ACCESS_KEY_ID) === null || _c === void 0 ? void 0 : _c.trim();
    const secretAccessKey = (_d = process.env.STORAGE_SECRET_ACCESS_KEY) === null || _d === void 0 ? void 0 : _d.trim();
    const region = ((_e = process.env.PUBLIC_STORAGE_REGION) === null || _e === void 0 ? void 0 : _e.trim()) ||
        ((_f = process.env.STORAGE_REGION) === null || _f === void 0 ? void 0 : _f.trim()) ||
        DEFAULT_REGION;
    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
        throw new Error("Arvan S3 public storage environment variables are not configured");
    }
    const baseUrl = ((_g = process.env.PUBLIC_STORAGE_BASE_URL) === null || _g === void 0 ? void 0 : _g.trim().replace(/\/+$/, "")) ||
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
function encodeRfc3986(value) {
    return encodeURIComponent(value).replace(/[!'()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
}
function encodeObjectKey(objectKey) {
    const trimmed = objectKey.replace(/^\/+/, "");
    if (!trimmed) {
        throw new Error("Object key must not be empty");
    }
    return trimmed.split("/").map(encodeRfc3986).join("/");
}
function sha256Hex(data) {
    return crypto_1.default.createHash("sha256").update(data).digest("hex");
}
function hmacSha256(key, data) {
    return crypto_1.default.createHmac("sha256", key).update(data).digest();
}
function deriveSigningKey(secretAccessKey, dateStamp, region) {
    const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, region);
    const kService = hmacSha256(kRegion, "s3");
    return hmacSha256(kService, "aws4_request");
}
function formatAmzDate(now) {
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    return { amzDate, dateStamp: amzDate.slice(0, 8) };
}
function buildPresignedUrl(cfg, method, objectKey, expiresIn, now, signedHeaderEntries) {
    const encodedKey = encodeObjectKey(objectKey);
    const baseUrl = new URL(cfg.endpoint);
    const basePath = baseUrl.pathname.replace(/\/+$/, "");
    const canonicalUri = `${basePath}/${encodeRfc3986(cfg.bucket)}/${encodedKey}`;
    const { amzDate, dateStamp } = formatAmzDate(now);
    const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
    const sortedHeaders = [
        ...signedHeaderEntries.map(([k, v]) => [k.toLowerCase(), v.trim()]),
        ["host", baseUrl.host],
    ].sort(([a], [b]) => a.localeCompare(b));
    const signedHeaders = sortedHeaders.map(([k]) => k).join(";");
    const canonicalHeaders = sortedHeaders.map(([k, v]) => `${k}:${v}\n`).join("");
    const queryParams = [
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
function createPresignedGetUrl(objectKey, ttlSec, now = new Date()) {
    const cfg = getStorageConfig();
    const expiresIn = ttlSec !== undefined && Number.isInteger(ttlSec) && ttlSec > 0
        ? ttlSec
        : cfg.segmentUrlTtlSeconds;
    return buildPresignedUrl(cfg, "GET", objectKey, expiresIn, now, []);
}
/**
 * Creates a path-style AWS SigV4 pre-signed PUT URL for uploading raw master
 * videos directly to the private Arvan S3 bucket.
 */
function createPresignedPutUrl(objectKey, contentType, ttlSec = 900, now = new Date()) {
    const expiresIn = Number.isInteger(ttlSec) && ttlSec > 0 ? ttlSec : 900;
    return buildPresignedUrl(getStorageConfig(), "PUT", objectKey, expiresIn, now, [
        ["content-type", contentType],
    ]);
}
/**
 * Returns the configured key prefix for public marketing media (default "media").
 */
function getPublicMediaPrefix() {
    return getPublicStorageConfig().mediaPrefix;
}
/**
 * Builds the permanent, non-presigned public URL for an object in the public
 * Arvan S3 bucket (`worldkarate-content`).
 */
function getPublicObjectUrl(objectKey) {
    const cfg = getPublicStorageConfig();
    return `${cfg.baseUrl}/${encodeObjectKey(objectKey)}`;
}
/**
 * Creates a path-style AWS SigV4 pre-signed PUT URL for uploading public media
 * directly from the browser to the public Arvan S3 bucket (`worldkarate-content`).
 */
function createPublicPresignedPutUrl(objectKey, contentType, ttlSec = 900, now = new Date()) {
    const expiresIn = Number.isInteger(ttlSec) && ttlSec > 0 ? ttlSec : 900;
    return buildPresignedUrl(getPublicStorageConfig(), "PUT", objectKey, expiresIn, now, [["content-type", contentType]]);
}
function signedPrivateRequest(method, objectKey, options) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        const cfg = getStorageConfig();
        const encodedKey = encodeObjectKey(objectKey);
        const baseUrl = new URL(cfg.endpoint);
        const basePath = baseUrl.pathname.replace(/\/+$/, "");
        const canonicalUri = `${basePath}/${encodeRfc3986(cfg.bucket)}/${encodedKey}`;
        const { amzDate, dateStamp } = formatAmzDate(new Date());
        const payload = (_a = options === null || options === void 0 ? void 0 : options.body) !== null && _a !== void 0 ? _a : "";
        const payloadHash = sha256Hex(payload);
        const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
        const canonicalHeaders = `host:${baseUrl.host}\n` +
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
        const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, ` +
            `SignedHeaders=${signedHeaders}, Signature=${signature}`;
        const headers = {
            "x-amz-date": amzDate,
            "x-amz-content-sha256": payloadHash,
            Authorization: authorization,
        };
        if (options === null || options === void 0 ? void 0 : options.contentType) {
            headers["Content-Type"] = options.contentType;
        }
        return fetch(`${baseUrl.origin}${canonicalUri}`, Object.assign(Object.assign({ method,
            headers }, ((options === null || options === void 0 ? void 0 : options.body) !== undefined ? { body: Buffer.from(options.body) } : {})), { signal: AbortSignal.timeout((_b = options === null || options === void 0 ? void 0 : options.timeoutMs) !== null && _b !== void 0 ? _b : FETCH_TIMEOUT_MS) }));
    });
}
/**
 * Fetches a UTF-8 text object (such as master.m3u8) from the private Arvan S3
 * bucket using SigV4 Authorization headers. Returns null when not found (404).
 */
function getPrivateObjectText(objectKey) {
    return __awaiter(this, void 0, void 0, function* () {
        const res = yield signedPrivateRequest("GET", objectKey);
        if (res.status === 404) {
            return null;
        }
        if (!res.ok) {
            throw new Error(`Arvan S3 GET ${objectKey} failed with HTTP ${res.status}`);
        }
        return res.text();
    });
}
/**
 * Downloads a binary object (such as a raw master video) from the private
 * Arvan S3 bucket. Returns null when not found (404).
 */
function getPrivateObjectBuffer(objectKey_1) {
    return __awaiter(this, arguments, void 0, function* (objectKey, timeoutMs = 120000) {
        const res = yield signedPrivateRequest("GET", objectKey, { timeoutMs });
        if (res.status === 404) {
            return null;
        }
        if (!res.ok) {
            throw new Error(`Arvan S3 GET ${objectKey} failed with HTTP ${res.status}`);
        }
        return Buffer.from(yield res.arrayBuffer());
    });
}
/**
 * Uploads a binary or text object (such as encrypted HLS segments or manifests)
 * to the private Arvan S3 bucket using SigV4 Authorization headers.
 */
function putPrivateObject(objectKey_1, body_1, contentType_1) {
    return __awaiter(this, arguments, void 0, function* (objectKey, body, contentType, timeoutMs = 120000) {
        const res = yield signedPrivateRequest("PUT", objectKey, {
            body,
            contentType,
            timeoutMs,
        });
        if (!res.ok) {
            throw new Error(`Arvan S3 PUT ${objectKey} failed with HTTP ${res.status}`);
        }
    });
}
/**
 * Rewrites a stored HLS playlist by replacing __KEY_URI__ with the authenticated
 * key endpoint and signing every relative .ts segment line with a pre-signed URL.
 */
function rewriteHlsManifest(rawManifest, options) {
    var _a;
    const normalizedPrefix = options.assetPrefix.trim().replace(/^\/+|\/+$/g, "");
    if (!normalizedPrefix ||
        normalizedPrefix.split("/").some((seg) => seg === "." || seg === "..")) {
        throw new Error("Invalid lesson assetPrefix");
    }
    const signer = (_a = options.signSegmentUrl) !== null && _a !== void 0 ? _a : ((key) => createPresignedGetUrl(key));
    const lines = rawManifest.split(/\r?\n/);
    return lines
        .map((line) => {
        const withKey = line.split("__KEY_URI__").join(options.keyUri);
        const trimmed = withKey.trim();
        if (!trimmed || trimmed.startsWith("#")) {
            return withKey;
        }
        if (trimmed.startsWith("/") ||
            /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) ||
            trimmed
                .split("/")
                .some((seg) => seg === "" || seg === "." || seg === "..")) {
            throw new Error(`Unsafe HLS segment reference: ${trimmed}`);
        }
        return signer(`${normalizedPrefix}/${trimmed}`);
    })
        .join("\n");
}
//# sourceMappingURL=arvanStorage.js.map