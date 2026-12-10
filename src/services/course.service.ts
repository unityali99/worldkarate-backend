import { Prisma, Role } from "@prisma/client";
import { CourseRepository } from "../repositories/course.repository";
import { UserRepository } from "../repositories/user.repository";
import { CourseType, CourseUpdateInput } from "../../schemas/Course";
import { isCoursePrivileged, ViewerUser } from "./playback.service";

export class CourseService {
  static async getAllCourses(styleSlug?: string) {
    return CourseRepository.findPublishedCatalog(styleSlug);
  }

  static async getCourseById(courseId: number, user?: ViewerUser) {
    const course = await CourseRepository.findCourseDetailById(courseId);
    if (
      !course ||
      course.deletedAt !== null ||
      (course.publishedAt === null && !isCoursePrivileged(course, user))
    ) {
      return {
        status: 404 as const,
        message: "دوره ای یافت نشد",
      };
    }

    return {
      status: 200 as const,
      course,
    };
  }

  static async getManageableCourses(user: ViewerUser) {
    if (user.role === Role.ADMIN) {
      return CourseRepository.findManageableCourses();
    }
    return CourseRepository.findManageableCourses(user.id);
  }

  static async createCourse(data: CourseType, user?: ViewerUser) {
    const {
      description,
      img,
      price,
      title,
      link,
      previewLinks,
      isForAnyStyle,
      styleIds,
      instructorId,
    } = data;

    const assignedInstructorId =
      user?.role === Role.ADMIN && instructorId !== undefined
        ? instructorId
        : user?.id;

    const uniqueStyleIds = styleIds ? [...new Set(styleIds)] : [];

    const course = await CourseRepository.create({
      description,
      title,
      img,
      ...(link !== undefined ? { link } : {}),
      ...(previewLinks !== undefined ? { previewLinks } : {}),
      ...(isForAnyStyle !== undefined ? { isForAnyStyle } : {}),
      price,
      ...(assignedInstructorId !== undefined
        ? { instructor: { connect: { id: assignedInstructorId } } }
        : {}),
      ...(uniqueStyleIds.length > 0
        ? {
            styles: {
              createMany: {
                data: uniqueStyleIds.map((styleId) => ({ styleId })),
                skipDuplicates: true,
              },
            },
          }
        : {}),
    });

    return {
      status: 200 as const,
      message: "دوره با موفقیت ایجاد شد",
      course,
    };
  }

  static async updateCourse(
    courseId: number,
    data: CourseUpdateInput,
    user: ViewerUser,
  ) {
    const existing = await CourseRepository.findById(courseId);
    if (!existing || existing.deletedAt !== null) {
      return {
        status: 404 as const,
        message: "دوره ای یافت نشد",
      };
    }

    if (!isCoursePrivileged(existing, user)) {
      return {
        status: 403 as const,
        message: "دسترسی غیرمجاز",
      };
    }

    const updateData: Prisma.CourseUpdateInput = {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.description !== undefined
        ? { description: data.description }
        : {}),
      ...(data.price !== undefined ? { price: data.price } : {}),
      ...(data.img !== undefined ? { img: data.img } : {}),
      ...(data.link !== undefined ? { link: data.link } : {}),
      ...(data.previewLinks !== undefined
        ? { previewLinks: data.previewLinks }
        : {}),
      ...(data.isForAnyStyle !== undefined
        ? { isForAnyStyle: data.isForAnyStyle }
        : {}),
    };

    if (user.role === Role.ADMIN && data.instructorId !== undefined) {
      updateData.instructor =
        data.instructorId === null
          ? { disconnect: true }
          : { connect: { id: data.instructorId } };
    }

    const course = await CourseRepository.updateCourseWithStyles(
      courseId,
      updateData,
      data.styleIds,
    );

    return {
      status: 200 as const,
      course,
    };
  }

  static async setCoursePublished(
    courseId: number,
    published: boolean,
    user: ViewerUser,
  ) {
    const existing = await CourseRepository.findById(courseId);
    if (!existing || existing.deletedAt !== null) {
      return {
        status: 404 as const,
        message: "دوره ای یافت نشد",
      };
    }

    if (!isCoursePrivileged(existing, user)) {
      return {
        status: 403 as const,
        message: "دسترسی غیرمجاز",
      };
    }

    if (published) {
      const readyCount = await CourseRepository.countReadyLessons(courseId);
      if (readyCount < 1) {
        return {
          status: 400 as const,
          message: "برای انتشار دوره حداقل یک درس آماده لازم است",
        };
      }
    }

    const course = await CourseRepository.updateById(courseId, {
      publishedAt: published ? new Date() : null,
    });

    return {
      status: 200 as const,
      course,
    };
  }

  static async deleteCourse(courseId: number, user?: ViewerUser) {
    const existing = await CourseRepository.findById(courseId);
    if (!existing || existing.deletedAt !== null) {
      return {
        status: 404 as const,
        message: "دوره ای یافت نشد",
      };
    }

    if (user && !isCoursePrivileged(existing, user)) {
      return {
        status: 403 as const,
        message: "دسترسی غیرمجاز",
      };
    }

    await CourseRepository.softDeleteById(courseId);
    return {
      status: 200 as const,
      message: "دوره با موفقیت حذف شد",
    };
  }

  static async getUserCourses(userId: number) {
    return CourseRepository.findByUserId(userId);
  }

  static async getAdminCoursesByEmail(email: string) {
    const user = await UserRepository.findByEmail(email);
    if (!user) {
      return {
        status: 400 as const,
        message: "کاربری با این ایمل وجود ندارد",
      };
    }

    const userOnCourses = await UserRepository.findEnrolledCourseIds(user.id);
    const courseIds = userOnCourses.map((c) => c.courseId);
    const courses = await CourseRepository.findByIds(courseIds);

    return {
      status: 200 as const,
      courses,
    };
  }
}
