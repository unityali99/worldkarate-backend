import crypto from "crypto";
import { describe, it, expect, afterEach } from "vitest";
import {
  LESSON_KEY_BYTES,
  WRAP_ALGORITHM,
  unwrapLessonKey,
  wrapLessonKey,
} from "../utils/lessonKeyCrypto";

const ORIGINAL_MAIN_KEY = process.env.KEYS_MAIN_KEY;

afterEach(() => {
  if (ORIGINAL_MAIN_KEY === undefined) {
    delete process.env.KEYS_MAIN_KEY;
  } else {
    process.env.KEYS_MAIN_KEY = ORIGINAL_MAIN_KEY;
  }
});

describe("lessonKeyCrypto", () => {
  it("wraps and unwraps a 16-byte lesson key roundtrip", () => {
    const rawKey = crypto.randomBytes(LESSON_KEY_BYTES);
    const wrapped = wrapLessonKey(rawKey);

    expect(wrapped.algorithm).toBe(WRAP_ALGORITHM);
    expect(wrapped.iv).toHaveLength(12);
    expect(wrapped.authTag).toHaveLength(16);
    expect(wrapped.wrappedKey).toHaveLength(16);
    expect(wrapped.wrappedKey.equals(rawKey)).toBe(false);

    const unwrapped = unwrapLessonKey(wrapped);
    expect(unwrapped.equals(rawKey)).toBe(true);
  });

  it("supports base64 KEYS_MAIN_KEY and Uint8Array inputs from Prisma", () => {
    process.env.KEYS_MAIN_KEY = crypto.randomBytes(32).toString("base64");
    const rawKey = crypto.randomBytes(LESSON_KEY_BYTES);
    const wrapped = wrapLessonKey(rawKey);

    const unwrapped = unwrapLessonKey({
      wrappedKey: new Uint8Array(wrapped.wrappedKey),
      iv: new Uint8Array(wrapped.iv),
      authTag: new Uint8Array(wrapped.authTag),
      algorithm: wrapped.algorithm,
    });
    expect(unwrapped.equals(rawKey)).toBe(true);
  });

  it("uses a fresh random IV on every wrap call", () => {
    const rawKey = crypto.randomBytes(LESSON_KEY_BYTES);
    const first = wrapLessonKey(rawKey);
    const second = wrapLessonKey(rawKey);

    expect(first.iv.equals(second.iv)).toBe(false);
    expect(first.wrappedKey.equals(second.wrappedKey)).toBe(false);
  });

  it("rejects tampered ciphertext or authTag", () => {
    const rawKey = crypto.randomBytes(LESSON_KEY_BYTES);
    const wrapped = wrapLessonKey(rawKey);

    const badCipher = Buffer.from(wrapped.wrappedKey);
    badCipher[0] ^= 0xff;
    expect(() =>
      unwrapLessonKey({ ...wrapped, wrappedKey: badCipher }),
    ).toThrow();

    const badTag = Buffer.from(wrapped.authTag);
    badTag[0] ^= 0xff;
    expect(() => unwrapLessonKey({ ...wrapped, authTag: badTag })).toThrow();
  });

  it("rejects unwrapping with a different KEYS_MAIN_KEY", () => {
    const rawKey = crypto.randomBytes(LESSON_KEY_BYTES);
    const wrapped = wrapLessonKey(rawKey);

    process.env.KEYS_MAIN_KEY = "f".repeat(64);
    expect(() => unwrapLessonKey(wrapped)).toThrow();
  });

  it("validates key lengths and missing KEYS_MAIN_KEY", () => {
    expect(() => wrapLessonKey(Buffer.alloc(15))).toThrow(
      "Lesson key must be exactly 16 bytes",
    );

    delete process.env.KEYS_MAIN_KEY;
    expect(() => wrapLessonKey(Buffer.alloc(16))).toThrow(
      "KEYS_MAIN_KEY is not configured",
    );
  });
});
