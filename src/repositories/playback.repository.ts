import prisma from "../../prisma/db";
import { LessonProcessState } from "@prisma/client";

export interface OutlineLessonProgress {
  positionSec: number;
  completedAt: Date | null;
}

export interface OutlineLessonRecord {
  id: number;
  title: string;
  description: string | null;
  coverImg: string | null;
  position: number;
  durationSec: number;
  isPreview: boolean;
  processState: LessonProcessState;
  progress?: OutlineLessonProgress[];
}

export interface OutlineSectionRecord {
  id: number;
  title: string;
  description: string | null;
  coverImg: string | null;
  position: number;
  lessons: OutlineLessonRecord[];
}

export interface OutlineCourseRecord {
  id: number;
  publishedAt: Date | null;
  deletedAt: Date | null;
  instructorId: number | null;
  sections: OutlineSectionRecord[];
}

export interface PlaybackLessonRecord {
  id: number;
  durationSec: number;
  isPreview: boolean;
  processState: LessonProcessState;
  assetPrefix: string | null;
  deletedAt: Date | null;
  section: {
    deletedAt: Date | null;
    courseId: number;
    course: {
      id: number;
      publishedAt: Date | null;
      deletedAt: Date | null;
      instructorId: number | null;
    };
  };
}

export interface PlaybackLessonKeyRecord extends PlaybackLessonRecord {
  key: {
    wrappedKey: Uint8Array;
    iv: Uint8Array;
    authTag: Uint8Array;
    algorithm: string;
  } | null;
}

export class PlaybackRepository {
  /**
   * Loads the course outline tree without ever selecting LessonKey, assetPrefix,
   * or masterKey. Attaches user watch progress only when userId is provided.
   */
  static async findCourseOutline(
    courseId: number,
    userId?: number,
  ): Promise<OutlineCourseRecord | null> {
    return prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        publishedAt: true,
        deletedAt: true,
        instructorId: true,
        sections: {
          where: { deletedAt: null },
          orderBy: { position: "asc" },
          select: {
            id: true,
            title: true,
            description: true,
            coverImg: true,
            position: true,
            lessons: {
              where: { deletedAt: null },
              orderBy: { position: "asc" },
              select: {
                id: true,
                title: true,
                description: true,
                coverImg: true,
                position: true,
                durationSec: true,
                isPreview: true,
                processState: true,
                progress:
                  userId !== undefined
                    ? {
                        where: { userId },
                        select: {
                          positionSec: true,
                          completedAt: true,
                        },
                      }
                    : false,
              },
            },
          },
        },
      },
    });
  }

  /**
   * Loads lesson playback metadata and owning section/course flags without
   * selecting LessonKey or masterKey.
   */
  static async findLessonForPlayback(
    lessonId: number,
  ): Promise<PlaybackLessonRecord | null> {
    return prisma.lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        durationSec: true,
        isPreview: true,
        processState: true,
        assetPrefix: true,
        deletedAt: true,
        section: {
          select: {
            deletedAt: true,
            courseId: true,
            course: {
              select: {
                id: true,
                publishedAt: true,
                deletedAt: true,
                instructorId: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * Loads lesson playback metadata together with its wrapped LessonKey row.
   * Only used by the authenticated key delivery endpoint.
   */
  static async findLessonKeyForPlayback(
    lessonId: number,
  ): Promise<PlaybackLessonKeyRecord | null> {
    return prisma.lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        durationSec: true,
        isPreview: true,
        processState: true,
        assetPrefix: true,
        deletedAt: true,
        key: {
          select: {
            wrappedKey: true,
            iv: true,
            authTag: true,
            algorithm: true,
          },
        },
        section: {
          select: {
            deletedAt: true,
            courseId: true,
            course: {
              select: {
                id: true,
                publishedAt: true,
                deletedAt: true,
                instructorId: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * Saves the viewer's playback position and preserves an existing
   * completedAt timestamp when rewatching from earlier positions.
   */
  static async upsertLessonProgress(
    userId: number,
    lessonId: number,
    positionSec: number,
    completedAt?: Date,
  ) {
    return prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId, lessonId } },
      create: {
        userId,
        lessonId,
        positionSec,
        completedAt: completedAt ?? null,
      },
      update: {
        positionSec,
        ...(completedAt !== undefined ? { completedAt } : {}),
      },
    });
  }
}
