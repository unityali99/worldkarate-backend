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
exports.PipelineRepository = void 0;
const db_1 = __importDefault(require("../../prisma/db"));
const client_1 = require("@prisma/client");
class PipelineRepository {
    /**
     * Lists non-deleted lessons waiting to be packaged (UPLOADED or stale PROCESSING).
     */
    static findPendingLessons(staleBefore, courseId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.lesson.findMany({
                where: {
                    deletedAt: null,
                    masterKey: { not: null },
                    section: Object.assign(Object.assign({ deletedAt: null }, (courseId !== undefined ? { courseId } : {})), { course: { deletedAt: null } }),
                    OR: [
                        { processState: client_1.LessonProcessState.UPLOADED },
                        {
                            processState: client_1.LessonProcessState.PROCESSING,
                            OR: [
                                { processingSince: null },
                                { processingSince: { lt: staleBefore } },
                            ],
                        },
                    ],
                },
                orderBy: { updatedAt: "asc" },
                select: {
                    id: true,
                    masterKey: true,
                    processState: true,
                    processingSince: true,
                    updatedAt: true,
                    section: {
                        select: {
                            courseId: true,
                        },
                    },
                },
            });
        });
    }
    static findLessonMeta(lessonId) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.lesson.findUnique({
                where: { id: lessonId },
                select: {
                    id: true,
                    masterKey: true,
                    processState: true,
                    processingSince: true,
                    deletedAt: true,
                    section: {
                        select: {
                            deletedAt: true,
                            courseId: true,
                            course: {
                                select: {
                                    deletedAt: true,
                                },
                            },
                        },
                    },
                },
            });
        });
    }
    /**
     * Atomically claims an UPLOADED or stale PROCESSING lesson. Returns null if
     * another worker already claimed it or the lesson is ineligible.
     */
    static claimLesson(lessonId, now, staleBefore) {
        return __awaiter(this, void 0, void 0, function* () {
            const result = yield db_1.default.lesson.updateMany({
                where: {
                    id: lessonId,
                    deletedAt: null,
                    masterKey: { not: null },
                    section: {
                        deletedAt: null,
                        course: { deletedAt: null },
                    },
                    OR: [
                        { processState: client_1.LessonProcessState.UPLOADED },
                        {
                            processState: client_1.LessonProcessState.PROCESSING,
                            OR: [
                                { processingSince: null },
                                { processingSince: { lt: staleBefore } },
                            ],
                        },
                    ],
                },
                data: {
                    processState: client_1.LessonProcessState.PROCESSING,
                    processingSince: now,
                    failureInfo: null,
                },
            });
            if (result.count === 0) {
                return null;
            }
            const claimed = yield this.findLessonMeta(lessonId);
            if (!claimed || !claimed.masterKey || !claimed.processingSince) {
                return null;
            }
            return {
                id: claimed.id,
                courseId: claimed.section.courseId,
                masterKey: claimed.masterKey,
                processState: claimed.processState,
                processingSince: claimed.processingSince,
            };
        });
    }
    /**
     * Transitions a PROCESSING lesson to READY and upserts its wrapped LessonKey
     * atomically inside one transaction.
     */
    static completeLesson(lessonId, data) {
        return __awaiter(this, void 0, void 0, function* () {
            return db_1.default.$transaction((tx) => __awaiter(this, void 0, void 0, function* () {
                const updated = yield tx.lesson.updateMany({
                    where: {
                        id: lessonId,
                        deletedAt: null,
                        processState: client_1.LessonProcessState.PROCESSING,
                        section: {
                            deletedAt: null,
                            course: { deletedAt: null },
                        },
                    },
                    data: {
                        durationSec: data.durationSec,
                        assetPrefix: data.assetPrefix,
                        processState: client_1.LessonProcessState.READY,
                        processingSince: null,
                        failureInfo: null,
                    },
                });
                if (updated.count === 0) {
                    return false;
                }
                const wrappedKey = new Uint8Array(data.wrappedKey);
                const iv = new Uint8Array(data.iv);
                const authTag = new Uint8Array(data.authTag);
                yield tx.lessonKey.upsert({
                    where: { lessonId },
                    create: {
                        lessonId,
                        wrappedKey,
                        iv,
                        authTag,
                        algorithm: data.algorithm,
                    },
                    update: {
                        wrappedKey,
                        iv,
                        authTag,
                        algorithm: data.algorithm,
                    },
                });
                return true;
            }));
        });
    }
    /**
     * Marks an UPLOADED or PROCESSING lesson as FAILED with diagnostic details.
     */
    static failLesson(lessonId, failureInfo) {
        return __awaiter(this, void 0, void 0, function* () {
            const result = yield db_1.default.lesson.updateMany({
                where: {
                    id: lessonId,
                    deletedAt: null,
                    processState: {
                        in: [client_1.LessonProcessState.UPLOADED, client_1.LessonProcessState.PROCESSING],
                    },
                    section: {
                        deletedAt: null,
                        course: { deletedAt: null },
                    },
                },
                data: {
                    processState: client_1.LessonProcessState.FAILED,
                    processingSince: null,
                    failureInfo,
                },
            });
            return result.count > 0;
        });
    }
}
exports.PipelineRepository = PipelineRepository;
//# sourceMappingURL=pipeline.repository.js.map