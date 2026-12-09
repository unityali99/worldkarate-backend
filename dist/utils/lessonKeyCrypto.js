"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WRAP_ALGORITHM = exports.GCM_AUTH_TAG_BYTES = exports.GCM_IV_BYTES = exports.LESSON_KEY_BYTES = void 0;
exports.parseMainKey = parseMainKey;
exports.wrapLessonKey = wrapLessonKey;
exports.unwrapLessonKey = unwrapLessonKey;
const crypto_1 = __importDefault(require("crypto"));
exports.LESSON_KEY_BYTES = 16;
exports.GCM_IV_BYTES = 12;
exports.GCM_AUTH_TAG_BYTES = 16;
exports.WRAP_ALGORITHM = "aes-256-gcm";
const MAIN_KEY_BYTES = 32;
/**
 * Parses KEYS_MAIN_KEY (64-char hex or base64 encoding 32 bytes).
 */
function parseMainKey() {
    var _a;
    const raw = (_a = process.env.KEYS_MAIN_KEY) === null || _a === void 0 ? void 0 : _a.trim();
    if (!raw) {
        throw new Error("KEYS_MAIN_KEY is not configured");
    }
    let key;
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
        key = Buffer.from(raw, "hex");
    }
    else if (/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
        key = Buffer.from(raw, "base64");
    }
    else {
        throw new Error("KEYS_MAIN_KEY must be a 32-byte key (64 hex chars or base64)");
    }
    if (key.length !== MAIN_KEY_BYTES) {
        throw new Error("KEYS_MAIN_KEY must be a 32-byte key (64 hex chars or base64)");
    }
    return key;
}
/**
 * Encrypts a 16-byte AES-128 lesson key with KEYS_MAIN_KEY using AES-256-GCM.
 */
function wrapLessonKey(rawKey) {
    if (!Buffer.isBuffer(rawKey) || rawKey.length !== exports.LESSON_KEY_BYTES) {
        throw new Error(`Lesson key must be exactly ${exports.LESSON_KEY_BYTES} bytes`);
    }
    const mainKey = parseMainKey();
    const iv = crypto_1.default.randomBytes(exports.GCM_IV_BYTES);
    const cipher = crypto_1.default.createCipheriv(exports.WRAP_ALGORITHM, mainKey, iv);
    const wrappedKey = Buffer.concat([cipher.update(rawKey), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return {
        wrappedKey,
        iv,
        authTag,
        algorithm: exports.WRAP_ALGORITHM,
    };
}
/**
 * Decrypts a wrapped LessonKey record back into the raw 16-byte AES-128 key.
 */
function unwrapLessonKey(record) {
    if (record.algorithm !== undefined && record.algorithm !== exports.WRAP_ALGORITHM) {
        throw new Error(`Unsupported key wrap algorithm: ${record.algorithm}`);
    }
    const wrappedKey = Buffer.from(record.wrappedKey);
    const iv = Buffer.from(record.iv);
    const authTag = Buffer.from(record.authTag);
    if (iv.length !== exports.GCM_IV_BYTES) {
        throw new Error(`Invalid IV length: expected ${exports.GCM_IV_BYTES} bytes`);
    }
    if (authTag.length !== exports.GCM_AUTH_TAG_BYTES) {
        throw new Error(`Invalid authTag length: expected ${exports.GCM_AUTH_TAG_BYTES} bytes`);
    }
    if (wrappedKey.length !== exports.LESSON_KEY_BYTES) {
        throw new Error(`Invalid wrappedKey length: expected ${exports.LESSON_KEY_BYTES} bytes`);
    }
    const mainKey = parseMainKey();
    const decipher = crypto_1.default.createDecipheriv(exports.WRAP_ALGORITHM, mainKey, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(wrappedKey), decipher.final()]);
}
//# sourceMappingURL=lessonKeyCrypto.js.map