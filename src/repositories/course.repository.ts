import prisma from "../../prisma/db";
import { LessonProcessState, Prisma } from "@prisma/client";

const publicInstructorSelect = {
  id: true,
  firstName: true,
  lastName: true,
  instructorProfile: true,
} as const;

export class CourseRepository {
  static async findAll(params?: {
    where?: Prisma.CourseWhereInput;
    include?: Prisma.CourseInclude;
    orderBy?: Prisma.CourseOrderByWithRelationInput;
  }) {
    return prisma.course.findMany(params);
  }

  static async findPublishedCatalog(styleSlug?: string) {
    return prisma.course.findMany({
      where: {
        deletedAt: null,
        publishedAt: { not: null },
        ...(styleSlug
          ? {
              OR: [
                { isForAnyStyle: true },
                { styles: { some: { style: { slug: styleSlug } } } },
              ],
            }
          : {}),
      },
      orderBy: { publishedAt: "desc" },
      include: {
        styles: { include: { style: true } },
        instructor: { select: publicInstructorSelect },
      },
    });
  }

  static async findById(id: number, include?: Prisma.CourseInclude) {
    return prisma.course.findUnique({ where: { id }, include });
  }

  static async findCourseDetailById(id: number) {
    return prisma.course.findUnique({
      where: { id },
      include: {
        styles: { include: { style: true } },
        blocks: {
          where: { sectionId: null, lessonId: null },
          orderBy: { position: "asc" },
        },
        instructor: { select: publicInstructorSelect },
      },
    });
  }

  static async findManageableCourses(instructorId?: number) {
    return prisma.course.findMany({
      where: {
        deletedAt: null,
        ...(instructorId !== undefined ? { instructorId } : {}),
      },
      orderBy: { updatedAt: "desc" },
      include: {
        styles: { include: { style: true } },
      },
    });
  }

  static async findByIds(ids: number[]) {
    return prisma.course.findMany({ where: { id: { in: ids } } });
  }

  static async findByUserId(userId: number) {
    return prisma.course.findMany({ where: { users: { some: { userId } } } });
  }

  static async findByInstructorId(instructorId: number) {
    return prisma.course.findMany({
      where: { instructorId, deletedAt: null },
    });
  }

  static async countReadyLessons(courseId: number): Promise<number> {
    return prisma.lesson.count({
      where: {
        deletedAt: null,
        processState: LessonProcessState.READY,
        section: {
          courseId,
          deletedAt: null,
        },
      },
    });
  }

  static async create(data: Prisma.CourseCreateInput) {
    return prisma.course.create({ data });
  }

  static async updateById(id: number, data: Prisma.CourseUpdateInput) {
    return prisma.course.update({ where: { id }, data });
  }

  static async updateCourseWithStyles(
    id: number,
    data: Prisma.CourseUpdateInput,
    styleIds?: number[],
  ) {
    return prisma.$transaction(async (tx) => {
      if (styleIds !== undefined) {
        await tx.courseStyle.deleteMany({ where: { courseId: id } });
        const uniqueIds = [...new Set(styleIds)];
        if (uniqueIds.length > 0) {
          await tx.courseStyle.createMany({
            data: uniqueIds.map((styleId) => ({ courseId: id, styleId })),
            skipDuplicates: true,
          });
        }
      }

      return tx.course.update({
        where: { id },
        data,
        include: {
          styles: { include: { style: true } },
        },
      });
    });
  }

  static async softDeleteById(id: number) {
    return prisma.course.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        publishedAt: null,
      },
    });
  }

  static async deleteById(id: number) {
    return prisma.course.delete({ where: { id } });
  }
}
