import crypto from "crypto";

export const LESSON_KEY_BYTES = 16;
export const GCM_IV_BYTES = 12;
export const GCM_AUTH_TAG_BYTES = 16;
export const WRAP_ALGORITHM = "aes-256-gcm";
const MAIN_KEY_BYTES = 32;

export interface WrappedLessonKey {
  wrappedKey: Buffer;
  iv: Buffer;
  authTag: Buffer;
  algorithm: string;
}

export interface WrappedLessonKeyRecord {
  wrappedKey: Buffer | Uint8Array;
  iv: Buffer | Uint8Array;
  authTag: Buffer | Uint8Array;
  algorithm?: string;
}

/**
 * Parses KEYS_MAIN_KEY (64-char hex or base64 encoding 32 bytes).
 */
export function parseMainKey(): Buffer {
  const raw = process.env.KEYS_MAIN_KEY?.trim();
  if (!raw) {
    throw new Error("KEYS_MAIN_KEY is not configured");
  }

  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, "hex");
  } else if (/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
    key = Buffer.from(raw, "base64");
  } else {
    throw new Error(
      "KEYS_MAIN_KEY must be a 32-byte key (64 hex chars or base64)",
    );
  }

  if (key.length !== MAIN_KEY_BYTES) {
    throw new Error(
      "KEYS_MAIN_KEY must be a 32-byte key (64 hex chars or base64)",
    );
  }

  return key;
}

/**
 * Encrypts a 16-byte AES-128 lesson key with KEYS_MAIN_KEY using AES-256-GCM.
 */
export function wrapLessonKey(rawKey: Buffer): WrappedLessonKey {
  if (!Buffer.isBuffer(rawKey) || rawKey.length !== LESSON_KEY_BYTES) {
    throw new Error(`Lesson key must be exactly ${LESSON_KEY_BYTES} bytes`);
  }

  const mainKey = parseMainKey();
  const iv = crypto.randomBytes(GCM_IV_BYTES);
  const cipher = crypto.createCipheriv(WRAP_ALGORITHM, mainKey, iv);
  const wrappedKey = Buffer.concat([cipher.update(rawKey), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    wrappedKey,
    iv,
    authTag,
    algorithm: WRAP_ALGORITHM,
  };
}

/**
 * Decrypts a wrapped LessonKey record back into the raw 16-byte AES-128 key.
 */
export function unwrapLessonKey(record: WrappedLessonKeyRecord): Buffer {
  if (record.algorithm !== undefined && record.algorithm !== WRAP_ALGORITHM) {
    throw new Error(`Unsupported key wrap algorithm: ${record.algorithm}`);
  }

  const wrappedKey = Buffer.from(record.wrappedKey);
  const iv = Buffer.from(record.iv);
  const authTag = Buffer.from(record.authTag);

  if (iv.length !== GCM_IV_BYTES) {
    throw new Error(`Invalid IV length: expected ${GCM_IV_BYTES} bytes`);
  }
  if (authTag.length !== GCM_AUTH_TAG_BYTES) {
    throw new Error(
      `Invalid authTag length: expected ${GCM_AUTH_TAG_BYTES} bytes`,
    );
  }
  if (wrappedKey.length !== LESSON_KEY_BYTES) {
    throw new Error(
      `Invalid wrappedKey length: expected ${LESSON_KEY_BYTES} bytes`,
    );
  }

  const mainKey = parseMainKey();
  const decipher = crypto.createDecipheriv(WRAP_ALGORITHM, mainKey, iv);
  decipher.setAuthTag(authTag);

  return Buffer.concat([decipher.update(wrappedKey), decipher.final()]);
}
