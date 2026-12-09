import { LessonProcessState, Role, User } from "@prisma/client";
import { PlaybackRepository } from "../repositories/playback.repository";
import { UserRepository } from "../repositories/user.repository";
import { signPlaybackTicket } from "../../utils/playbackTicket";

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
    if (!lesson || lesson.section.courseId !== courseId) {
      return {
        status: 404 as const,
        message: "درس یافت نشد",
      };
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
      return {
        status: access.status,
        message: access.message,
      };
    }

    const { token, expiresAt } = signPlaybackTicket({
      cid: courseId,
      lid: lessonId,
      uid: user?.id,
      prv: lesson.isPreview,
    });

    const baseUrl = (process.env.BACKEND_URL || "").replace(/\/+$/, "");
    const manifestPath = `/course/${courseId}/lesson/${lessonId}/manifest?t=${encodeURIComponent(token)}`;
    const manifestUrl = baseUrl ? `${baseUrl}${manifestPath}` : manifestPath;

    return {
      status: 200 as const,
      manifestUrl,
      expiresAt,
    };
  }
}
