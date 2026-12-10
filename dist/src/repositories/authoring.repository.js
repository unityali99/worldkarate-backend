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
exports.AuthoringRepository = void 0;
const db_1 = __importDefault(require("../../prisma/db"));
class AuthoringRepository {
    static findCourseOwnership(courseId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.findUnique({
                where: { id: courseId },
                select: {
                    id: true,
                    instructorId: true,
                    deletedAt: true,
                },
            });
        });
    }
    static createSection(courseId, data) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            return db_1.default.section.create({
                data: {
                    courseId,
                    title: data.title,
                    description: (_a = data.description) !== null && _a !== void 0 ? _a : null,
                    coverImg: (_b = data.coverImg) !== null && _b !== void 0 ? _b : null,
                    position: data.position,
                },
            });
        });
    }
    static findSectionInCourse(sectionId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.section.findUnique({
                where: { id: sectionId },
                select: {
                    id: true,
                    courseId: true,
                    deletedAt: true,
                },
            });
        });
    }
    static updateSection(sectionId, data) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.section.update({
                where: { id: sectionId },
                data,
            });
        });
    }
    static softDeleteSection(sectionId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.section.update({
                where: { id: sectionId },
                data: { deletedAt: new Date() },
            });
        });
    }
    static createLesson(sectionId, data) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c;
            return db_1.default.lesson.create({
                data: {
                    sectionId,
                    title: data.title,
                    description: (_a = data.description) !== null && _a !== void 0 ? _a : null,
                    coverImg: (_b = data.coverImg) !== null && _b !== void 0 ? _b : null,
                    position: data.position,
                    isPreview: (_c = data.isPreview) !== null && _c !== void 0 ? _c : false,
                },
            });
        });
    }
    static findLessonInCourse(lessonId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.lesson.findUnique({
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
        });
    }
    static updateLesson(lessonId, data) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.lesson.update({
                where: { id: lessonId },
                data,
            });
        });
    }
    static softDeleteLesson(lessonId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.lesson.update({
                where: { id: lessonId },
                data: { deletedAt: new Date() },
            });
        });
    }
    static replaceContentBlocks(target, blocks) {
        return __awaiter(this, void 0, void 0, function* () {
            const ownerWhere = target.courseId !== undefined
                ? { courseId: target.courseId, sectionId: null, lessonId: null }
                : target.sectionId !== undefined
                    ? { sectionId: target.sectionId }
                    : { lessonId: target.lessonId };
            return db_1.default.$transaction((tx) => __awaiter(this, void 0, void 0, function* () {
                yield tx.contentBlock.deleteMany({ where: ownerWhere });
                if (blocks.length > 0) {
                    yield tx.contentBlock.createMany({
                        data: blocks.map((block) => {
                            var _a, _b, _c, _d;
                            return ({
                                type: block.type,
                                body: block.body,
                                caption: (_a = block.caption) !== null && _a !== void 0 ? _a : null,
                                position: block.position,
                                courseId: (_b = target.courseId) !== null && _b !== void 0 ? _b : null,
                                sectionId: (_c = target.sectionId) !== null && _c !== void 0 ? _c : null,
                                lessonId: (_d = target.lessonId) !== null && _d !== void 0 ? _d : null,
                            });
                        }),
                    });
                }
                return tx.contentBlock.findMany({
                    where: ownerWhere,
                    orderBy: { position: "asc" },
                });
            }));
        });
    }
    static findAllStyles() {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.style.findMany({
                orderBy: { name: "asc" },
            });
        });
    }
    static findStyleById(styleId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.style.findUnique({ where: { id: styleId } });
        });
    }
    static createStyle(data) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.style.create({ data });
        });
    }
    static updateStyle(styleId, data) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.style.update({
                where: { id: styleId },
                data,
            });
        });
    }
    static deleteStyle(styleId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.style.delete({ where: { id: styleId } });
        });
    }
    static findInstructorProfile(userId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.instructorProfile.findUnique({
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
        });
    }
    static upsertInstructorProfile(userId, data) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            return db_1.default.instructorProfile.upsert({
                where: { userId },
                create: {
                    userId,
                    bio: data.bio,
                    photo: (_a = data.photo) !== null && _a !== void 0 ? _a : null,
                    rank: (_b = data.rank) !== null && _b !== void 0 ? _b : null,
                },
                update: Object.assign(Object.assign({ bio: data.bio }, (data.photo !== undefined ? { photo: data.photo } : {})), (data.rank !== undefined ? { rank: data.rank } : {})),
            });
        });
    }
}
exports.AuthoringRepository = AuthoringRepository;
//# sourceMappingURL=authoring.repository.js.map