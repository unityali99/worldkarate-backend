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
exports.PlaybackRepository = void 0;
const db_1 = __importDefault(require("../../prisma/db"));
class PlaybackRepository {
    /**
     * Loads the course outline tree without ever selecting LessonKey, assetPrefix,
     * or masterKey. Attaches user watch progress only when userId is provided.
     */
    static findCourseOutline(courseId, userId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.course.findUnique({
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
                                    progress: userId !== undefined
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
        });
    }
    /**
     * Loads lesson playback metadata and owning section/course flags without
     * selecting LessonKey or masterKey.
     */
    static findLessonForPlayback(lessonId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.lesson.findUnique({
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
        });
    }
    /**
     * Loads lesson playback metadata together with its wrapped LessonKey row.
     * Only used by the authenticated key delivery endpoint.
     */
    static findLessonKeyForPlayback(lessonId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.lesson.findUnique({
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
        });
    }
    /**
     * Saves the viewer's playback position and preserves an existing
     * completedAt timestamp when rewatching from earlier positions.
     */
    static upsertLessonProgress(userId, lessonId, positionSec, completedAt) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.lessonProgress.upsert({
                where: { userId_lessonId: { userId, lessonId } },
                create: {
                    userId,
                    lessonId,
                    positionSec,
                    completedAt: completedAt !== null && completedAt !== void 0 ? completedAt : null,
                },
                update: Object.assign({ positionSec }, (completedAt !== undefined ? { completedAt } : {})),
            });
        });
    }
}
exports.PlaybackRepository = PlaybackRepository;
//# sourceMappingURL=playback.repository.js.map