import crypto from "crypto";
import { LessonProcessState } from "@prisma/client";
import { AuthoringRepository } from "../repositories/authoring.repository";
import {
  ContentBlocksReplaceInput,
  InstructorProfileInput,
  LessonCreateInput,
  LessonUpdateInput,
  LessonUploadUrlInput,
  PublicMediaContentType,
  PublicMediaUploadUrlInput,
  SectionCreateInput,
  SectionUpdateInput,
  StyleCreateInput,
  StyleUpdateInput,
} from "../../schemas/Authoring";
import { isCoursePrivileged, ViewerUser } from "./playback.service";
import {
  createPresignedPutUrl,
  createPublicPresignedPutUrl,
  getPublicMediaPrefix,
  getPublicObjectUrl,
} from "../../utils/arvanStorage";

const CONTENT_TYPE_EXTENSIONS: Record<
  LessonUploadUrlInput["contentType"],
  string
> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/x-matroska": "mkv",
  "video/webm": "webm",
};

const PUBLIC_MEDIA_EXTENSIONS: Record<PublicMediaContentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

const UPLOAD_URL_TTL_SEC = 900;

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: unknown }).code === "P2002"
  );
}

async function requireCourseOwner(courseId: number, user: ViewerUser) {
  const course = await AuthoringRepository.findCourseOwnership(courseId);
  if (!course || course.deletedAt !== null) {
    return { status: 404 as const, message: "دوره ای یافت نشد" };
  }
  if (!isCoursePrivileged(course, user)) {
    return { status: 403 as const, message: "دسترسی غیرمجاز" };
  }
  return null;
}

async function requireSectionInCourse(courseId: number, sectionId: number) {
  const section = await AuthoringRepository.findSectionInCourse(sectionId);
  if (!section || section.deletedAt !== null || section.courseId !== courseId) {
    return {
      error: { status: 404 as const, message: "بخش یافت نشد" },
      section: null,
    };
  }
  return { error: null, section };
}

async function requireLessonInCourse(courseId: number, lessonId: number) {
  const lesson = await AuthoringRepository.findLessonInCourse(lessonId);
  if (
    !lesson ||
    lesson.deletedAt !== null ||
    lesson.section.deletedAt !== null ||
    lesson.section.courseId !== courseId
  ) {
    return {
      error: { status: 404 as const, message: "درس یافت نشد" },
      lesson: null,
    };
  }
  return { error: null, lesson };
}

export class AuthoringService {
  static async createSection(
    courseId: number,
    data: SectionCreateInput,
    user: ViewerUser,
  ) {
    const denial = await requireCourseOwner(courseId, user);
    if (denial) return denial;

    const section = await AuthoringRepository.createSection(courseId, data);
    return { status: 201 as const, section };
  }

  static async updateSection(
    courseId: number,
    sectionId: number,
    data: SectionUpdateInput,
    user: ViewerUser,
  ) {
    const denial = await requireCourseOwner(courseId, user);
    if (denial) return denial;

    const { error } = await requireSectionInCourse(courseId, sectionId);
    if (error) return error;

    const section = await AuthoringRepository.updateSection(sectionId, {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.description !== undefined
        ? { description: data.description }
        : {}),
      ...(data.coverImg !== undefined ? { coverImg: data.coverImg } : {}),
      ...(data.position !== undefined ? { position: data.position } : {}),
    });

    return { status: 200 as const, section };
  }

  static async deleteSection(
    courseId: number,
    sectionId: number,
    user: ViewerUser,
  ) {
    const denial = await requireCourseOwner(courseId, user);
    if (denial) return denial;

    const { error } = await requireSectionInCourse(courseId, sectionId);
    if (error) return error;

    await AuthoringRepository.softDeleteSection(sectionId);
    return { status: 200 as const, success: true };
  }

  static async createLesson(
    courseId: number,
    sectionId: number,
    data: LessonCreateInput,
    user: ViewerUser,
  ) {
    const denial = await requireCourseOwner(courseId, user);
    if (denial) return denial;

    const { error } = await requireSectionInCourse(courseId, sectionId);
    if (error) return error;

    const lesson = await AuthoringRepository.createLesson(sectionId, data);
    return { status: 201 as const, lesson };
  }

  static async updateLesson(
    courseId: number,
    lessonId: number,
    data: LessonUpdateInput,
    user: ViewerUser,
  ) {
    const denial = await requireCourseOwner(courseId, user);
    if (denial) return denial;

    const { error } = await requireLessonInCourse(courseId, lessonId);
    if (error) return error;

    const lesson = await AuthoringRepository.updateLesson(lessonId, {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.description !== undefined
        ? { description: data.description }
        : {}),
      ...(data.coverImg !== undefined ? { coverImg: data.coverImg } : {}),
      ...(data.position !== undefined ? { position: data.position } : {}),
      ...(data.isPreview !== undefined ? { isPreview: data.isPreview } : {}),
    });

    return { status: 200 as const, lesson };
  }

  static async deleteLesson(
    courseId: number,
    lessonId: number,
    user: ViewerUser,
  ) {
    const denial = await requireCourseOwner(courseId, user);
    if (denial) return denial;

    const { error } = await requireLessonInCourse(courseId, lessonId);
    if (error) return error;

    await AuthoringRepository.softDeleteLesson(lessonId);
    return { status: 200 as const, success: true };
  }

  static async createLessonUploadUrl(
    courseId: number,
    lessonId: number,
    input: LessonUploadUrlInput,
    user: ViewerUser,
  ) {
    const denial = await requireCourseOwner(courseId, user);
    if (denial) return denial;

    const { error, lesson } = await requireLessonInCourse(courseId, lessonId);
    if (error) return error;

    if (lesson!.processState === LessonProcessState.PROCESSING) {
      return {
        status: 409 as const,
        message: "ویدیو در حال پردازش است",
      };
    }

    const ext = CONTENT_TYPE_EXTENSIONS[input.contentType];
    const masterKey = `masters/${courseId}/${lessonId}.${ext}`;
    await AuthoringRepository.updateLesson(lessonId, { masterKey });

    const uploadUrl = createPresignedPutUrl(
      masterKey,
      input.contentType,
      UPLOAD_URL_TTL_SEC,
    );

    return {
      status: 200 as const,
      uploadUrl,
      masterKey,
      expiresInSec: UPLOAD_URL_TTL_SEC,
    };
  }

  static async createPublicMediaUploadUrl(
    input: PublicMediaUploadUrlInput,
    user: ViewerUser,
  ) {
    if (input.scope === "course" && input.courseId !== undefined) {
      const denial = await requireCourseOwner(input.courseId, user);
      if (denial) return denial;
    }

    const prefix = getPublicMediaPrefix();
    const ext = PUBLIC_MEDIA_EXTENSIONS[input.contentType];
    const token = crypto.randomBytes(12).toString("hex");

    const objectKey =
      input.scope === "instructor"
        ? `${prefix}/instructors/${user.id}/${token}.${ext}`
        : input.courseId !== undefined
          ? `${prefix}/courses/${input.courseId}/${token}.${ext}`
          : `${prefix}/courses/drafts/${user.id}/${token}.${ext}`;

    const uploadUrl = createPublicPresignedPutUrl(
      objectKey,
      input.contentType,
      UPLOAD_URL_TTL_SEC,
    );
    const publicUrl = getPublicObjectUrl(objectKey);

    return {
      status: 200 as const,
      uploadUrl,
      publicUrl,
      objectKey,
      expiresInSec: UPLOAD_URL_TTL_SEC,
    };
  }

  static async markLessonUploaded(
    courseId: number,
    lessonId: number,
    user: ViewerUser,
  ) {
    const denial = await requireCourseOwner(courseId, user);
    if (denial) return denial;

    const { error, lesson } = await requireLessonInCourse(courseId, lessonId);
    if (error) return error;

    if (!lesson!.masterKey) {
      return {
        status: 400 as const,
        message: "ابتدا لینک آپلود را دریافت و فایل را آپلود کنید",
      };
    }

    if (lesson!.processState === LessonProcessState.PROCESSING) {
      return {
        status: 409 as const,
        message: "ویدیو در حال پردازش است",
      };
    }

    const updated = await AuthoringRepository.updateLesson(lessonId, {
      processState: LessonProcessState.UPLOADED,
      failureInfo: null,
    });

    return { status: 200 as const, lesson: updated };
  }

  static async replaceContentBlocks(
    courseId: number,
    input: ContentBlocksReplaceInput,
    user: ViewerUser,
  ) {
    const denial = await requireCourseOwner(courseId, user);
    if (denial) return denial;

    const { target, blocks } = input;
    if (target.courseId !== undefined && target.courseId !== courseId) {
      return { status: 404 as const, message: "دوره ای یافت نشد" };
    }
    if (target.sectionId !== undefined) {
      const { error } = await requireSectionInCourse(courseId, target.sectionId);
      if (error) return error;
    }
    if (target.lessonId !== undefined) {
      const { error } = await requireLessonInCourse(courseId, target.lessonId);
      if (error) return error;
    }

    const saved = await AuthoringRepository.replaceContentBlocks(target, blocks);
    return { status: 200 as const, blocks: saved };
  }

  static async listStyles() {
    return AuthoringRepository.findAllStyles();
  }

  static async createStyle(data: StyleCreateInput) {
    try {
      const style = await AuthoringRepository.createStyle(data);
      return { status: 201 as const, style };
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        return {
          status: 409 as const,
          message: "سبک با این نام یا شناسه قبلا ثبت شده است",
        };
      }
      throw err;
    }
  }

  static async updateStyle(styleId: number, data: StyleUpdateInput) {
    const existing = await AuthoringRepository.findStyleById(styleId);
    if (!existing) {
      return { status: 404 as const, message: "سبک یافت نشد" };
    }

    try {
      const style = await AuthoringRepository.updateStyle(styleId, {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.slug !== undefined ? { slug: data.slug } : {}),
      });
      return { status: 200 as const, style };
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        return {
          status: 409 as const,
          message: "سبک با این نام یا شناسه قبلا ثبت شده است",
        };
      }
      throw err;
    }
  }

  static async deleteStyle(styleId: number) {
    const existing = await AuthoringRepository.findStyleById(styleId);
    if (!existing) {
      return { status: 404 as const, message: "سبک یافت نشد" };
    }

    await AuthoringRepository.deleteStyle(styleId);
    return { status: 200 as const, success: true };
  }

  static async getInstructorProfile(userId: number) {
    const profile = await AuthoringRepository.findInstructorProfile(userId);
    if (!profile) {
      return { status: 404 as const, message: "پروفایل مدرس یافت نشد" };
    }
    return { status: 200 as const, profile };
  }

  static async upsertInstructorProfile(
    userId: number,
    data: InstructorProfileInput,
  ) {
    const profile = await AuthoringRepository.upsertInstructorProfile(
      userId,
      data,
    );
    return { status: 200 as const, profile };
  }
}
