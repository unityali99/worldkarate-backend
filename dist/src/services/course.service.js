"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CourseService = void 0;
const client_1 = require("@prisma/client");
const course_repository_1 = require("../repositories/course.repository");
const user_repository_1 = require("../repositories/user.repository");
const playback_service_1 = require("./playback.service");
class CourseService {
    static getAllCourses(styleSlug) {
        return __awaiter(this, void 0, void 0, function* () {
            return course_repository_1.CourseRepository.findPublishedCatalog(styleSlug);
        });
    }
    static getCourseById(courseId, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const course = yield course_repository_1.CourseRepository.findCourseDetailById(courseId);
            if (!course ||
                course.deletedAt !== null ||
                (course.publishedAt === null && !(0, playback_service_1.isCoursePrivileged)(course, user))) {
                return {
                    status: 404,
                    message: "دوره ای یافت نشد",
                };
            }
            return {
                status: 200,
                course,
            };
        });
    }
    static getManageableCourses(user) {
        return __awaiter(this, void 0, void 0, function* () {
            if (user.role === client_1.Role.ADMIN) {
                return course_repository_1.CourseRepository.findManageableCourses();
            }
            return course_repository_1.CourseRepository.findManageableCourses(user.id);
        });
    }
    static createCourse(data, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const { description, img, price, title, link, previewLinks, isForAnyStyle, styleIds, instructorId, } = data;
            const assignedInstructorId = (user === null || user === void 0 ? void 0 : user.role) === client_1.Role.ADMIN && instructorId !== undefined
                ? instructorId
                : user === null || user === void 0 ? void 0 : user.id;
            const uniqueStyleIds = styleIds ? [...new Set(styleIds)] : [];
            const course = yield course_repository_1.CourseRepository.create(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({ description,
                title,
                img }, (link !== undefined ? { link } : {})), (previewLinks !== undefined ? { previewLinks } : {})), (isForAnyStyle !== undefined ? { isForAnyStyle } : {})), { price }), (assignedInstructorId !== undefined
                ? { instructor: { connect: { id: assignedInstructorId } } }
                : {})), (uniqueStyleIds.length > 0
                ? {
                    styles: {
                        createMany: {
                            data: uniqueStyleIds.map((styleId) => ({ styleId })),
                            skipDuplicates: true,
                        },
                    },
                }
                : {})));
            return {
                status: 200,
                message: "دوره با موفقیت ایجاد شد",
                course,
            };
        });
    }
    static updateCourse(courseId, data, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const existing = yield course_repository_1.CourseRepository.findById(courseId);
            if (!existing || existing.deletedAt !== null) {
                return {
                    status: 404,
                    message: "دوره ای یافت نشد",
                };
            }
            if (!(0, playback_service_1.isCoursePrivileged)(existing, user)) {
                return {
                    status: 403,
                    message: "دسترسی غیرمجاز",
                };
            }
            const updateData = Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({}, (data.title !== undefined ? { title: data.title } : {})), (data.description !== undefined
                ? { description: data.description }
                : {})), (data.price !== undefined ? { price: data.price } : {})), (data.img !== undefined ? { img: data.img } : {})), (data.link !== undefined ? { link: data.link } : {})), (data.previewLinks !== undefined
                ? { previewLinks: data.previewLinks }
                : {})), (data.isForAnyStyle !== undefined
                ? { isForAnyStyle: data.isForAnyStyle }
                : {}));
            if (user.role === client_1.Role.ADMIN && data.instructorId !== undefined) {
                updateData.instructor =
                    data.instructorId === null
                        ? { disconnect: true }
                        : { connect: { id: data.instructorId } };
            }
            const course = yield course_repository_1.CourseRepository.updateCourseWithStyles(courseId, updateData, data.styleIds);
            return {
                status: 200,
                course,
            };
        });
    }
    static setCoursePublished(courseId, published, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const existing = yield course_repository_1.CourseRepository.findById(courseId);
            if (!existing || existing.deletedAt !== null) {
                return {
                    status: 404,
                    message: "دوره ای یافت نشد",
                };
            }
            if (!(0, playback_service_1.isCoursePrivileged)(existing, user)) {
                return {
                    status: 403,
                    message: "دسترسی غیرمجاز",
                };
            }
            if (published) {
                const readyCount = yield course_repository_1.CourseRepository.countReadyLessons(courseId);
                if (readyCount < 1) {
                    return {
                        status: 400,
                        message: "برای انتشار دوره حداقل یک درس آماده لازم است",
                    };
                }
            }
            const course = yield course_repository_1.CourseRepository.updateById(courseId, {
                publishedAt: published ? new Date() : null,
            });
            return {
                status: 200,
                course,
            };
        });
    }
    static deleteCourse(courseId, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const existing = yield course_repository_1.CourseRepository.findById(courseId);
            if (!existing || existing.deletedAt !== null) {
                return {
                    status: 404,
                    message: "دوره ای یافت نشد",
                };
            }
            if (user && !(0, playback_service_1.isCoursePrivileged)(existing, user)) {
                return {
                    status: 403,
                    message: "دسترسی غیرمجاز",
                };
            }
            yield course_repository_1.CourseRepository.softDeleteById(courseId);
            return {
                status: 200,
                message: "دوره با موفقیت حذف شد",
            };
        });
    }
    static getUserCourses(userId) {
        return __awaiter(this, void 0, void 0, function* () {
            return course_repository_1.CourseRepository.findByUserId(userId);
        });
    }
    static getAdminCoursesByEmail(email) {
        return __awaiter(this, void 0, void 0, function* () {
            const user = yield user_repository_1.UserRepository.findByEmail(email);
            if (!user) {
                return {
                    status: 400,
                    message: "کاربری با این ایمل وجود ندارد",
                };
            }
            const userOnCourses = yield user_repository_1.UserRepository.findEnrolledCourseIds(user.id);
            const courseIds = userOnCourses.map((c) => c.courseId);
            const courses = yield course_repository_1.CourseRepository.findByIds(courseIds);
            return {
                status: 200,
                courses,
            };
        });
    }
}
exports.CourseService = CourseService;
//# sourceMappingURL=course.service.js.map