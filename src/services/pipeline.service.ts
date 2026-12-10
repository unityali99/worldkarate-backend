import { PipelineRepository } from "../repositories/pipeline.repository";
import {
  LESSON_KEY_BYTES,
  wrapLessonKey,
} from "../../utils/lessonKeyCrypto";
import { PipelineCompleteInput } from "../../schemas/Pipeline";

export const PROCESSING_TIMEOUT_MS = 30 * 60 * 1000;

function normalizeAssetPrefix(raw: string): string | null {
  const trimmed = raw.trim().replace(/^\/+|\/+$/g, "");
  if (!trimmed || /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) {
    return null;
  }

  const segments = trimmed.split("/");
  if (segments.some((seg) => seg === "" || seg === "." || seg === "..")) {
    return null;
  }

  return trimmed;
}

function decodeStrictLessonKey(rawKeyBase64: string): Buffer | null {
  const trimmed = rawKeyBase64.trim();
  if (
    !trimmed ||
    trimmed.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed)
  ) {
    return null;
  }

  const key = Buffer.from(trimmed, "base64");
  return key.length === LESSON_KEY_BYTES ? key : null;
}

async function resolveMissReason(
  lessonId: number,
  requireMasterKey = false,
): Promise<{ status: 404 | 409; message: string }> {
  const meta = await PipelineRepository.findLessonMeta(lessonId);
  if (
    !meta ||
    meta.deletedAt !== null ||
    meta.section.deletedAt !== null ||
    meta.section.course.deletedAt !== null ||
    (requireMasterKey && !meta.masterKey)
  ) {
    return {
      status: 404,
      message: "درس یا فایل اصلی یافت نشد",
    };
  }

  return {
    status: 409,
    message: "وضعیت فعلی درس برای این عملیات معتبر نیست",
  };
}

export class PipelineService {
  static async listPending(courseId?: number, now = new Date()) {
    const staleBefore = new Date(now.getTime() - PROCESSING_TIMEOUT_MS);
    const rows = await PipelineRepository.findPendingLessons(
      staleBefore,
      courseId,
    );

    return {
      status: 200 as const,
      pending: rows.map((row) => ({
        lessonId: row.id,
        courseId: row.section.courseId,
        masterKey: row.masterKey!,
        processState: row.processState,
        processingSince: row.processingSince,
        updatedAt: row.updatedAt,
      })),
    };
  }

  static async claimLesson(lessonId: number, now = new Date()) {
    const staleBefore = new Date(now.getTime() - PROCESSING_TIMEOUT_MS);
    const lesson = await PipelineRepository.claimLesson(
      lessonId,
      now,
      staleBefore,
    );

    if (!lesson) {
      return resolveMissReason(lessonId, true);
    }

    return {
      status: 200 as const,
      lesson,
    };
  }

  static async completeLesson(lessonId: number, input: PipelineCompleteInput) {
    const assetPrefix = normalizeAssetPrefix(input.assetPrefix);
    if (!assetPrefix) {
      return {
        status: 400 as const,
        message: "مسیر assetPrefix نامعتبر است",
      };
    }

    const rawKey = decodeStrictLessonKey(input.rawKeyBase64);
    if (!rawKey) {
      return {
        status: 400 as const,
        message: "کلید رمزنگاری باید دقیقا 16 بایت base64 معتبر باشد",
      };
    }

    const wrapped = wrapLessonKey(rawKey);
    const completed = await PipelineRepository.completeLesson(lessonId, {
      durationSec: input.durationSec,
      assetPrefix,
      wrappedKey: wrapped.wrappedKey,
      iv: wrapped.iv,
      authTag: wrapped.authTag,
      algorithm: wrapped.algorithm,
    });

    if (!completed) {
      return resolveMissReason(lessonId, false);
    }

    return {
      status: 200 as const,
      success: true,
    };
  }

  static async failLesson(lessonId: number, failureInfo: string) {
    const failed = await PipelineRepository.failLesson(lessonId, failureInfo);
    if (!failed) {
      return resolveMissReason(lessonId, false);
    }

    return {
      status: 200 as const,
      success: true,
    };
  }
}
