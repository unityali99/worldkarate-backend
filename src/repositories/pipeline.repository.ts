import prisma from "../../prisma/db";
import { LessonProcessState } from "@prisma/client";

export interface PendingLessonRecord {
  id: number;
  masterKey: string | null;
  processState: LessonProcessState;
  processingSince: Date | null;
  updatedAt: Date;
  section: {
    courseId: number;
  };
}

export interface PipelineLessonMeta {
  id: number;
  masterKey: string | null;
  processState: LessonProcessState;
  processingSince: Date | null;
  deletedAt: Date | null;
  section: {
    deletedAt: Date | null;
    courseId: number;
    course: {
      deletedAt: Date | null;
    };
  };
}

export interface ClaimedLessonRecord {
  id: number;
  courseId: number;
  masterKey: string;
  processState: LessonProcessState;
  processingSince: Date;
}

export interface CompleteLessonPayload {
  durationSec: number;
  assetPrefix: string;
  wrappedKey: Buffer;
  iv: Buffer;
  authTag: Buffer;
  algorithm: string;
}

export class PipelineRepository {
  /**
   * Lists non-deleted lessons waiting to be packaged (UPLOADED or stale PROCESSING).
   */
  static async findPendingLessons(
    staleBefore: Date,
    courseId?: number,
  ): Promise<PendingLessonRecord[]> {
    return prisma.lesson.findMany({
      where: {
        deletedAt: null,
        masterKey: { not: null },
        section: {
          deletedAt: null,
          ...(courseId !== undefined ? { courseId } : {}),
          course: { deletedAt: null },
        },
        OR: [
          { processState: LessonProcessState.UPLOADED },
          {
            processState: LessonProcessState.PROCESSING,
            OR: [
              { processingSince: null },
              { processingSince: { lt: staleBefore } },
            ],
          },
        ],
      },
      orderBy: { updatedAt: "asc" },
      select: {
        id: true,
        masterKey: true,
        processState: true,
        processingSince: true,
        updatedAt: true,
        section: {
          select: {
            courseId: true,
          },
        },
      },
    });
  }

  static async findLessonMeta(
    lessonId: number,
  ): Promise<PipelineLessonMeta | null> {
    return prisma.lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        masterKey: true,
        processState: true,
        processingSince: true,
        deletedAt: true,
        section: {
          select: {
            deletedAt: true,
            courseId: true,
            course: {
              select: {
                deletedAt: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * Atomically claims an UPLOADED or stale PROCESSING lesson. Returns null if
   * another worker already claimed it or the lesson is ineligible.
   */
  static async claimLesson(
    lessonId: number,
    now: Date,
    staleBefore: Date,
  ): Promise<ClaimedLessonRecord | null> {
    const result = await prisma.lesson.updateMany({
      where: {
        id: lessonId,
        deletedAt: null,
        masterKey: { not: null },
        section: {
          deletedAt: null,
          course: { deletedAt: null },
        },
        OR: [
          { processState: LessonProcessState.UPLOADED },
          {
            processState: LessonProcessState.PROCESSING,
            OR: [
              { processingSince: null },
              { processingSince: { lt: staleBefore } },
            ],
          },
        ],
      },
      data: {
        processState: LessonProcessState.PROCESSING,
        processingSince: now,
        failureInfo: null,
      },
    });

    if (result.count === 0) {
      return null;
    }

    const claimed = await this.findLessonMeta(lessonId);
    if (!claimed || !claimed.masterKey || !claimed.processingSince) {
      return null;
    }

    return {
      id: claimed.id,
      courseId: claimed.section.courseId,
      masterKey: claimed.masterKey,
      processState: claimed.processState,
      processingSince: claimed.processingSince,
    };
  }

  /**
   * Transitions a PROCESSING lesson to READY and upserts its wrapped LessonKey
   * atomically inside one transaction.
   */
  static async completeLesson(
    lessonId: number,
    data: CompleteLessonPayload,
  ): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.lesson.updateMany({
        where: {
          id: lessonId,
          deletedAt: null,
          processState: LessonProcessState.PROCESSING,
          section: {
            deletedAt: null,
            course: { deletedAt: null },
          },
        },
        data: {
          durationSec: data.durationSec,
          assetPrefix: data.assetPrefix,
          processState: LessonProcessState.READY,
          processingSince: null,
          failureInfo: null,
        },
      });

      if (updated.count === 0) {
        return false;
      }

      const wrappedKey = new Uint8Array(data.wrappedKey);
      const iv = new Uint8Array(data.iv);
      const authTag = new Uint8Array(data.authTag);

      await tx.lessonKey.upsert({
        where: { lessonId },
        create: {
          lessonId,
          wrappedKey,
          iv,
          authTag,
          algorithm: data.algorithm,
        },
        update: {
          wrappedKey,
          iv,
          authTag,
          algorithm: data.algorithm,
        },
      });

      return true;
    });
  }

  /**
   * Marks an UPLOADED or PROCESSING lesson as FAILED with diagnostic details.
   */
  static async failLesson(
    lessonId: number,
    failureInfo: string,
  ): Promise<boolean> {
    const result = await prisma.lesson.updateMany({
      where: {
        id: lessonId,
        deletedAt: null,
        processState: {
          in: [LessonProcessState.UPLOADED, LessonProcessState.PROCESSING],
        },
        section: {
          deletedAt: null,
          course: { deletedAt: null },
        },
      },
      data: {
        processState: LessonProcessState.FAILED,
        processingSince: null,
        failureInfo,
      },
    });

    return result.count > 0;
  }
}
