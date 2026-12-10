import { LessonProcessState, Role, User } from "@prisma/client";
import {
  PlaybackLessonRecord,
  PlaybackRepository,
} from "../repositories/playback.repository";
import { UserRepository } from "../repositories/user.repository";
import {
  PlaybackTicketPayload,
  signPlaybackTicket,
  verifyPlaybackTicket,
} from "../../utils/playbackTicket";
import {
  getPrivateObjectText,
  rewriteHlsManifest,
} from "../../utils/arvanStorage";
import { unwrapLessonKey } from "../../utils/lessonKeyCrypto";

export type ViewerUser = Pick<User, "id" | "role">;

export interface CanPlayInput {
  course: {
    publishedAt: Date | null;
    deletedAt: Date | null;
    instructorId: number | null;
  };
  sectionDeletedAt: Date | null;
  lesson: {
    deletedAt: Date | null;
    processState: LessonProcessState;
    assetPrefix: string | null;
    isPreview: boolean;
  };
  user?: ViewerUser | null;
  isEnrolled: boolean;
}

export type CanPlayResult =
  | { allowed: true }
  | { allowed: false; status: 403 | 404; message: string };

/**
 * Returns true if the viewer is an ADMIN or the INSTRUCTOR who owns the course.
 */
export function isCoursePrivileged(
  course: { instructorId: number | null },
  user?: ViewerUser | null,
): boolean {
  if (!user) return false;
  if (user.role === Role.ADMIN) return true;
  return (
    user.role === Role.INSTRUCTOR &&
    course.instructorId !== null &&
    course.instructorId === user.id
  );
}

/**
 * Pure playback authorization check enforcing lifecycle (not deleted, published
 * or privileged owner, lesson READY with assetPrefix) and access rights.
 */
export function canPlay(input: CanPlayInput): CanPlayResult {
  const { course, sectionDeletedAt, lesson, user, isEnrolled } = input;

  if (
    course.deletedAt !== null ||
    sectionDeletedAt !== null ||
    lesson.deletedAt !== null
  ) {
    return { allowed: false, status: 404, message: "درس یافت نشد" };
  }

  const privileged = isCoursePrivileged(course, user);
  if (course.publishedAt === null && !privileged) {
    return { allowed: false, status: 404, message: "دوره یافت نشد" };
  }

  if (
    lesson.processState !== LessonProcessState.READY ||
    !lesson.assetPrefix
  ) {
    return {
      allowed: false,
      status: 404,
      message: "ویدیوی این درس هنوز آماده پخش نیست",
    };
  }

  if (privileged || lesson.isPreview || isEnrolled) {
    return { allowed: true };
  }

  return {
    allowed: false,
    status: 403,
    message: "برای مشاهده این درس باید در دوره ثبت نام کنید",
  };
}

export const COMPLETION_THRESHOLD_SEC = 5;

export function evaluateLessonProgress(
  rawPositionSec: number,
  durationSec: number,
): { positionSec: number; completed: boolean } {
  const floored = Math.max(0, Math.floor(rawPositionSec));
  const positionSec =
    durationSec > 0 ? Math.min(floored, durationSec) : floored;
  const completed =
    durationSec > 0 &&
    positionSec >= Math.max(0, durationSec - COMPLETION_THRESHOLD_SEC);

  return { positionSec, completed };
}

function buildBackendUrl(path: string): string {
  const baseUrl = (process.env.BACKEND_URL || "").replace(/\/+$/, "");
  return baseUrl ? `${baseUrl}${path}` : path;
}

type TicketVerification =
  | { payload: PlaybackTicketPayload }
  | { status: 403; message: string };

function verifyRouteTicket(
  token: string | undefined,
  courseId: number,
  lessonId: number,
): TicketVerification {
  if (!token) {
    return { status: 403, message: "توکن پخش نامعتبر یا منقضی شده است" };
  }

  const payload = verifyPlaybackTicket(token);
  if (!payload || payload.cid !== courseId || payload.lid !== lessonId) {
    return { status: 403, message: "توکن پخش نامعتبر یا منقضی شده است" };
  }

  return { payload };
}

async function checkLessonAccess(
  lesson: PlaybackLessonRecord | null,
  courseId: number,
  user?: ViewerUser | null,
): Promise<{ status: 403 | 404; message: string } | null> {
  if (!lesson || lesson.section.courseId !== courseId) {
    return { status: 404, message: "درس یافت نشد" };
  }

  const course = lesson.section.course;
  const privileged = isCoursePrivileged(course, user);
  const isEnrolled =
    user && !privileged && !lesson.isPreview
      ? Boolean(
          await UserRepository.findUserCourseEnrollment(user.id, courseId),
        )
      : false;

  const access = canPlay({
    course,
    sectionDeletedAt: lesson.section.deletedAt,
    lesson,
    user,
    isEnrolled,
  });

  if ("status" in access) {
    return { status: access.status, message: access.message };
  }

  return null;
}

async function authorizeLessonForTicket(
  lesson: PlaybackLessonRecord | null,
  courseId: number,
  ticket: PlaybackTicketPayload,
): Promise<{ status: 403 | 404; message: string } | null> {
  const user =
    ticket.uid !== undefined
      ? await UserRepository.findById(ticket.uid)
      : null;

  return checkLessonAccess(lesson, courseId, user);
}

export class PlaybackService {
  /**
   * Builds the course section/lesson outline with per-lesson lock flags and
   * user watch progress. Hides unpublished drafts and non-READY lessons from
   * non-privileged viewers.
   */
  static async getCourseOutline(courseId: number, user?: ViewerUser) {
    const course = await PlaybackRepository.findCourseOutline(
      courseId,
      user?.id,
    );

    if (!course || course.deletedAt !== null) {
      return {
        status: 404 as const,
        message: "دوره ای یافت نشد",
      };
    }

    const privileged = isCoursePrivileged(course, user);
    if (course.publishedAt === null && !privileged) {
      return {
        status: 404 as const,
        message: "دوره ای یافت نشد",
      };
    }

    const isEnrolled =
      user && !privileged
        ? Boolean(
            await UserRepository.findUserCourseEnrollment(user.id, courseId),
          )
        : false;

    const sections = course.sections.map((section) => ({
      id: section.id,
      title: section.title,
      description: section.description,
      coverImg: section.coverImg,
      position: section.position,
      lessons: section.lessons
        .filter(
          (lesson) =>
            privileged || lesson.processState === LessonProcessState.READY,
        )
        .map((lesson) => {
          const progress = lesson.progress?.[0];
          const locked = !(privileged || isEnrolled || lesson.isPreview);

          return {
            id: lesson.id,
            title: lesson.title,
            description: lesson.description,
            coverImg: lesson.coverImg,
            position: lesson.position,
            durationSec: lesson.durationSec,
            isPreview: lesson.isPreview,
            locked,
            positionSec: progress?.positionSec ?? 0,
            completedAt: progress?.completedAt ?? null,
          };
        }),
    }));

    return {
      status: 200 as const,
      sections,
    };
  }

  /**
   * Authorizes lesson playback via canPlay and returns a short-lived signed
   * manifest URL containing a 10-minute JWT playback ticket.
   */
  static async createPlaybackSession(
    courseId: number,
    lessonId: number,
    user?: ViewerUser,
  ) {
    const lesson = await PlaybackRepository.findLessonForPlayback(lessonId);
    const denial = await checkLessonAccess(lesson, courseId, user);
    if (denial) {
      return denial;
    }

    const { token, expiresAt } = signPlaybackTicket({
      cid: courseId,
      lid: lessonId,
      uid: user?.id,
      prv: lesson!.isPreview,
    });

    const manifestUrl = buildBackendUrl(
      `/course/${courseId}/lesson/${lessonId}/manifest?t=${encodeURIComponent(token)}`,
    );

    return {
      status: 200 as const,
      manifestUrl,
      expiresAt,
    };
  }

  /**
   * Verifies the playback ticket, fetches master.m3u8 from the private Arvan
   * bucket, and rewrites key and segment URIs for direct client streaming.
   */
  static async getLessonManifest(
    courseId: number,
    lessonId: number,
    token: string | undefined,
  ) {
    const ticketCheck = verifyRouteTicket(token, courseId, lessonId);
    if ("status" in ticketCheck) {
      return ticketCheck;
    }

    const lesson = await PlaybackRepository.findLessonForPlayback(lessonId);
    const denial = await authorizeLessonForTicket(
      lesson,
      courseId,
      ticketCheck.payload,
    );
    if (denial) {
      return denial;
    }

    const normalizedPrefix = lesson!.assetPrefix!.trim().replace(/^\/+|\/+$/g, "");
    const rawManifest = await getPrivateObjectText(
      `${normalizedPrefix}/master.m3u8`,
    );
    if (rawManifest === null) {
      return {
        status: 404 as const,
        message: "فایل پخش یافت نشد",
      };
    }

    const keyUri = buildBackendUrl(
      `/course/${courseId}/lesson/${lessonId}/key?t=${encodeURIComponent(token!)}`,
    );
    const manifest = rewriteHlsManifest(rawManifest, {
      assetPrefix: normalizedPrefix,
      keyUri,
    });

    return {
      status: 200 as const,
      manifest,
    };
  }

  /**
   * Verifies the playback ticket and live lesson access, unwraps the lesson's
   * 16-byte AES-128 key from LessonKey, and returns the raw key buffer.
   */
  static async getLessonKey(
    courseId: number,
    lessonId: number,
    token: string | undefined,
  ) {
    const ticketCheck = verifyRouteTicket(token, courseId, lessonId);
    if ("status" in ticketCheck) {
      return ticketCheck;
    }

    const lesson = await PlaybackRepository.findLessonKeyForPlayback(lessonId);
    const denial = await authorizeLessonForTicket(
      lesson,
      courseId,
      ticketCheck.payload,
    );
    if (denial) {
      return denial;
    }

    if (!lesson!.key) {
      return {
        status: 404 as const,
        message: "کلید پخش یافت نشد",
      };
    }

    const key = unwrapLessonKey(lesson!.key);
    return {
      status: 200 as const,
      key,
    };
  }

  /**
   * Authorizes lesson access via canPlay, clamps/evaluates the playback
   * position against durationSec, and upserts LessonProgress.
   */
  static async updateLessonProgress(
    courseId: number,
    lessonId: number,
    user: ViewerUser,
    rawPositionSec: number,
  ) {
    const lesson = await PlaybackRepository.findLessonForPlayback(lessonId);
    const denial = await checkLessonAccess(lesson, courseId, user);
    if (denial) {
      return denial;
    }

    const { positionSec, completed } = evaluateLessonProgress(
      rawPositionSec,
      lesson!.durationSec,
    );

    await PlaybackRepository.upsertLessonProgress(
      user.id,
      lessonId,
      positionSec,
      completed ? new Date() : undefined,
    );

    return { status: 204 as const };
  }
}
