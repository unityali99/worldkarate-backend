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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CourseRepository = void 0;
const db_1 = __importDefault(require("../../prisma/db"));
const client_1 = require("@prisma/client");
const publicInstructorSelect = {
    id: true,
    firstName: true,
    lastName: true,
    instructorProfile: true,
};
class CourseRepository {
    static findAll(params) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.findMany(params);
        });
    }
    static findPublishedCatalog(styleSlug) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.findMany({
                where: Object.assign({ deletedAt: null, publishedAt: { not: null } }, (styleSlug
                    ? {
                        OR: [
                            { isForAnyStyle: true },
                            { styles: { some: { style: { slug: styleSlug } } } },
                        ],
                    }
                    : {})),
                orderBy: { publishedAt: "desc" },
                include: {
                    styles: { include: { style: true } },
                    instructor: { select: publicInstructorSelect },
                },
            });
        });
    }
    static findById(id, include) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.findUnique({ where: { id }, include });
        });
    }
    static findCourseDetailById(id) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.findUnique({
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
        });
    }
    static findManageableCourses(instructorId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.findMany({
                where: Object.assign({ deletedAt: null }, (instructorId !== undefined ? { instructorId } : {})),
                orderBy: { updatedAt: "desc" },
                include: {
                    styles: { include: { style: true } },
                },
            });
        });
    }
    static findByIds(ids) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.findMany({ where: { id: { in: ids } } });
        });
    }
    static findByUserId(userId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.findMany({ where: { users: { some: { userId } } } });
        });
    }
    static findByInstructorId(instructorId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.findMany({
                where: { instructorId, deletedAt: null },
            });
        });
    }
    static countReadyLessons(courseId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.lesson.count({
                where: {
                    deletedAt: null,
                    processState: client_1.LessonProcessState.READY,
                    section: {
                        courseId,
                        deletedAt: null,
                    },
                },
            });
        });
    }
    static create(data) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.create({ data });
        });
    }
    static updateById(id, data) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.update({ where: { id }, data });
        });
    }
    static updateCourseWithStyles(id, data, styleIds) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.$transaction((tx) => __awaiter(this, void 0, void 0, function* () {
                if (styleIds !== undefined) {
                    yield tx.courseStyle.deleteMany({ where: { courseId: id } });
                    const uniqueIds = [...new Set(styleIds)];
                    if (uniqueIds.length > 0) {
                        yield tx.courseStyle.createMany({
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
            }));
        });
    }
    static softDeleteById(id) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.update({
                where: { id },
                data: {
                    deletedAt: new Date(),
                    publishedAt: null,
                },
            });
        });
    }
    static deleteById(id) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.delete({ where: { id } });
        });
    }
}
exports.CourseRepository = CourseRepository;
//# sourceMappingURL=course.repository.js.map