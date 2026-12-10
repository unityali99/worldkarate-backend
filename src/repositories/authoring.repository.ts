import prisma from "../../prisma/db";
import { BlockType, LessonProcessState, Prisma } from "@prisma/client";

export interface ContentBlockInputItem {
  type: BlockType;
  body: string;
  caption?: string | null;
  position: number;
}

export interface ContentBlockTarget {
  courseId?: number;
  sectionId?: number;
  lessonId?: number;
}

export class AuthoringRepository {
  static async findCourseOwnership(courseId: number) {
    return prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        instructorId: true,
        deletedAt: true,
      },
    });
  }

  static async createSection(
    courseId: number,
    data: {
      title: string;
      description?: string | null;
      coverImg?: string | null;
      position: number;
    },
  ) {
    return prisma.section.create({
      data: {
        courseId,
        title: data.title,
        description: data.description ?? null,
        coverImg: data.coverImg ?? null,
        position: data.position,
      },
    });
  }

  static async findSectionInCourse(sectionId: number) {
    return prisma.section.findUnique({
      where: { id: sectionId },
      select: {
        id: true,
        courseId: true,
        deletedAt: true,
      },
    });
  }

  static async updateSection(
    sectionId: number,
    data: Prisma.SectionUpdateInput,
  ) {
    return prisma.section.update({
      where: { id: sectionId },
      data,
    });
  }

  static async softDeleteSection(sectionId: number) {
    return prisma.section.update({
      where: { id: sectionId },
      data: { deletedAt: new Date() },
    });
  }

  static async createLesson(
    sectionId: number,
    data: {
      title: string;
      description?: string | null;
      coverImg?: string | null;
      position: number;
      isPreview?: boolean;
    },
  ) {
    return prisma.lesson.create({
      data: {
        sectionId,
        title: data.title,
        description: data.description ?? null,
        coverImg: data.coverImg ?? null,
        position: data.position,
        isPreview: data.isPreview ?? false,
      },
    });
  }

  static async findLessonInCourse(lessonId: number) {
    return prisma.lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        masterKey: true,
        processState: true,
        deletedAt: true,
        section: {
          select: {
            courseId: true,
            deletedAt: true,
          },
        },
      },
    });
  }

  static async updateLesson(
    lessonId: number,
    data: {
      title?: string;
      description?: string | null;
      coverImg?: string | null;
      position?: number;
      isPreview?: boolean;
      masterKey?: string | null;
      processState?: LessonProcessState;
      failureInfo?: string | null;
    },
  ) {
    return prisma.lesson.update({
      where: { id: lessonId },
      data,
    });
  }

  static async softDeleteLesson(lessonId: number) {
    return prisma.lesson.update({
      where: { id: lessonId },
      data: { deletedAt: new Date() },
    });
  }

  static async replaceContentBlocks(
    target: ContentBlockTarget,
    blocks: ContentBlockInputItem[],
  ) {
    const ownerWhere: Prisma.ContentBlockWhereInput =
      target.courseId !== undefined
        ? { courseId: target.courseId, sectionId: null, lessonId: null }
        : target.sectionId !== undefined
          ? { sectionId: target.sectionId }
          : { lessonId: target.lessonId };

    return prisma.$transaction(async (tx) => {
      await tx.contentBlock.deleteMany({ where: ownerWhere });

      if (blocks.length > 0) {
        await tx.contentBlock.createMany({
          data: blocks.map((block) => ({
            type: block.type,
            body: block.body,
            caption: block.caption ?? null,
            position: block.position,
            courseId: target.courseId ?? null,
            sectionId: target.sectionId ?? null,
            lessonId: target.lessonId ?? null,
          })),
        });
      }

      return tx.contentBlock.findMany({
        where: ownerWhere,
        orderBy: { position: "asc" },
      });
    });
  }

  static async findAllStyles() {
    return prisma.style.findMany({
      orderBy: { name: "asc" },
    });
  }

  static async findStyleById(styleId: number) {
    return prisma.style.findUnique({ where: { id: styleId } });
  }

  static async createStyle(data: { name: string; slug: string }) {
    return prisma.style.create({ data });
  }

  static async updateStyle(
    styleId: number,
    data: { name?: string; slug?: string },
  ) {
    return prisma.style.update({
      where: { id: styleId },
      data,
    });
  }

  static async deleteStyle(styleId: number) {
    return prisma.style.delete({ where: { id: styleId } });
  }

  static async findInstructorProfile(userId: number) {
    return prisma.instructorProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            role: true,
          },
        },
      },
    });
  }

  static async upsertInstructorProfile(
    userId: number,
    data: { bio: string; photo?: string | null; rank?: string | null },
  ) {
    return prisma.instructorProfile.upsert({
      where: { userId },
      create: {
        userId,
        bio: data.bio,
        photo: data.photo ?? null,
        rank: data.rank ?? null,
      },
      update: {
        bio: data.bio,
        ...(data.photo !== undefined ? { photo: data.photo } : {}),
        ...(data.rank !== undefined ? { rank: data.rank } : {}),
      },
    });
  }
}
