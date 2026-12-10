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
exports.PipelineService = exports.PROCESSING_TIMEOUT_MS = void 0;
const pipeline_repository_1 = require("../repositories/pipeline.repository");
const lessonKeyCrypto_1 = require("../../utils/lessonKeyCrypto");
exports.PROCESSING_TIMEOUT_MS = 30 * 60 * 1000;
function normalizeAssetPrefix(raw) {
    const trimmed = raw.trim().replace(/^\/+|\/+$/g, "");
    if (!trimmed || /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) {
        return null;
    }
    const segments = trimmed.split("/");
    if (segments.some((seg) => seg === "" || seg === "." || seg === "..")) {
        return null;
    }
    return trimmed;
}
function decodeStrictLessonKey(rawKeyBase64) {
    const trimmed = rawKeyBase64.trim();
    if (!trimmed ||
        trimmed.length % 4 !== 0 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed)) {
        return null;
    }
    const key = Buffer.from(trimmed, "base64");
    return key.length === lessonKeyCrypto_1.LESSON_KEY_BYTES ? key : null;
}
function resolveMissReason(lessonId_1) {
    return __awaiter(this, arguments, void 0, function* (lessonId, requireMasterKey = false) {
        const meta = yield pipeline_repository_1.PipelineRepository.findLessonMeta(lessonId);
        if (!meta ||
            meta.deletedAt !== null ||
            meta.section.deletedAt !== null ||
            meta.section.course.deletedAt !== null ||
            (requireMasterKey && !meta.masterKey)) {
            return {
                status: 404,
                message: "درس یا فایل اصلی یافت نشد",
            };
        }
        return {
            status: 409,
            message: "وضعیت فعلی درس برای این عملیات معتبر نیست",
        };
    });
}
class PipelineService {
    static listPending(courseId_1) {
        return __awaiter(this, arguments, void 0, function* (courseId, now = new Date()) {
            const staleBefore = new Date(now.getTime() - exports.PROCESSING_TIMEOUT_MS);
            const rows = yield pipeline_repository_1.PipelineRepository.findPendingLessons(staleBefore, courseId);
            return {
                status: 200,
                pending: rows.map((row) => ({
                    lessonId: row.id,
                    courseId: row.section.courseId,
                    masterKey: row.masterKey,
                    processState: row.processState,
                    processingSince: row.processingSince,
                    updatedAt: row.updatedAt,
                })),
            };
        });
    }
    static claimLesson(lessonId_1) {
        return __awaiter(this, arguments, void 0, function* (lessonId, now = new Date()) {
            const staleBefore = new Date(now.getTime() - exports.PROCESSING_TIMEOUT_MS);
            const lesson = yield pipeline_repository_1.PipelineRepository.claimLesson(lessonId, now, staleBefore);
            if (!lesson) {
                return resolveMissReason(lessonId, true);
            }
            return {
                status: 200,
                lesson,
            };
        });
    }
    static completeLesson(lessonId, input) {
        return __awaiter(this, void 0, void 0, function* () {
            const assetPrefix = normalizeAssetPrefix(input.assetPrefix);
            if (!assetPrefix) {
                return {
                    status: 400,
                    message: "مسیر assetPrefix نامعتبر است",
                };
            }
            const rawKey = decodeStrictLessonKey(input.rawKeyBase64);
            if (!rawKey) {
                return {
                    status: 400,
                    message: "کلید رمزنگاری باید دقیقا 16 بایت base64 معتبر باشد",
                };
            }
            const wrapped = (0, lessonKeyCrypto_1.wrapLessonKey)(rawKey);
            const completed = yield pipeline_repository_1.PipelineRepository.completeLesson(lessonId, {
                durationSec: input.durationSec,
                assetPrefix,
                wrappedKey: wrapped.wrappedKey,
                iv: wrapped.iv,
                authTag: wrapped.authTag,
                algorithm: wrapped.algorithm,
            });
            if (!completed) {
                return resolveMissReason(lessonId, false);
            }
            return {
                status: 200,
                success: true,
            };
        });
    }
    static failLesson(lessonId, failureInfo) {
        return __awaiter(this, void 0, void 0, function* () {
            const failed = yield pipeline_repository_1.PipelineRepository.failLesson(lessonId, failureInfo);
            if (!failed) {
                return resolveMissReason(lessonId, false);
            }
            return {
                status: 200,
                success: true,
            };
        });
    }
}
exports.PipelineService = PipelineService;
//# sourceMappingURL=pipeline.service.js.map