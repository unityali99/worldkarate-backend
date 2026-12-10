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
exports.PlaybackService = exports.COMPLETION_THRESHOLD_SEC = void 0;
exports.isCoursePrivileged = isCoursePrivileged;
exports.canPlay = canPlay;
exports.evaluateLessonProgress = evaluateLessonProgress;
const client_1 = require("@prisma/client");
const playback_repository_1 = require("../repositories/playback.repository");
const user_repository_1 = require("../repositories/user.repository");
const playbackTicket_1 = require("../../utils/playbackTicket");
const arvanStorage_1 = require("../../utils/arvanStorage");
const lessonKeyCrypto_1 = require("../../utils/lessonKeyCrypto");
/**
 * Returns true if the viewer is an ADMIN or the INSTRUCTOR who owns the course.
 */
function isCoursePrivileged(course, user) {
    if (!user)
        return false;
    if (user.role === client_1.Role.ADMIN)
        return true;
    return (user.role === client_1.Role.INSTRUCTOR &&
        course.instructorId !== null &&
        course.instructorId === user.id);
}
/**
 * Pure playback authorization check enforcing lifecycle (not deleted, published
 * or privileged owner, lesson READY with assetPrefix) and access rights.
 */
function canPlay(input) {
    const { course, sectionDeletedAt, lesson, user, isEnrolled } = input;
    if (course.deletedAt !== null ||
        sectionDeletedAt !== null ||
        lesson.deletedAt !== null) {
        return { allowed: false, status: 404, message: "درس یافت نشد" };
    }
    const privileged = isCoursePrivileged(course, user);
    if (course.publishedAt === null && !privileged) {
        return { allowed: false, status: 404, message: "دوره یافت نشد" };
    }
    if (lesson.processState !== client_1.LessonProcessState.READY ||
        !lesson.assetPrefix) {
        return {
            allowed: false,
            status: 404,
            message: "ویدیوی این درس هنوز آماده پخش نیست",
        };
    }
    if (privileged || lesson.isPreview || isEnrolled) {
        return { allowed: true };
    }
    return {
        allowed: false,
        status: 403,
        message: "برای مشاهده این درس باید در دوره ثبت نام کنید",
    };
}
exports.COMPLETION_THRESHOLD_SEC = 5;
function evaluateLessonProgress(rawPositionSec, durationSec) {
    const floored = Math.max(0, Math.floor(rawPositionSec));
    const positionSec = durationSec > 0 ? Math.min(floored, durationSec) : floored;
    const completed = durationSec > 0 &&
        positionSec >= Math.max(0, durationSec - exports.COMPLETION_THRESHOLD_SEC);
    return { positionSec, completed };
}
function buildBackendUrl(path) {
    const baseUrl = (process.env.BACKEND_URL || "").replace(/\/+$/, "");
    return baseUrl ? `${baseUrl}${path}` : path;
}
function verifyRouteTicket(token, courseId, lessonId) {
    if (!token) {
        return { status: 403, message: "توکن پخش نامعتبر یا منقضی شده است" };
    }
    const payload = (0, playbackTicket_1.verifyPlaybackTicket)(token);
    if (!payload || payload.cid !== courseId || payload.lid !== lessonId) {
        return { status: 403, message: "توکن پخش نامعتبر یا منقضی شده است" };
    }
    return { payload };
}
function checkLessonAccess(lesson, courseId, user) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!lesson || lesson.section.courseId !== courseId) {
            return { status: 404, message: "درس یافت نشد" };
        }
        const course = lesson.section.course;
        const privileged = isCoursePrivileged(course, user);
        const isEnrolled = user && !privileged && !lesson.isPreview
            ? Boolean(yield user_repository_1.UserRepository.findUserCourseEnrollment(user.id, courseId))
            : false;
        const access = canPlay({
            course,
            sectionDeletedAt: lesson.section.deletedAt,
            lesson,
            user,
            isEnrolled,
        });
        if ("status" in access) {
            return { status: access.status, message: access.message };
        }
        return null;
    });
}
function authorizeLessonForTicket(lesson, courseId, ticket) {
    return __awaiter(this, void 0, void 0, function* () {
        const user = ticket.uid !== undefined
            ? yield user_repository_1.UserRepository.findById(ticket.uid)
            : null;
        return checkLessonAccess(lesson, courseId, user);
    });
}
class PlaybackService {
    /**
     * Builds the course section/lesson outline with per-lesson lock flags and
     * user watch progress. Hides unpublished drafts and non-READY lessons from
     * non-privileged viewers.
     */
    static getCourseOutline(courseId, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const course = yield playback_repository_1.PlaybackRepository.findCourseOutline(courseId, user === null || user === void 0 ? void 0 : user.id);
            if (!course || course.deletedAt !== null) {
                return {
                    status: 404,
                    message: "دوره ای یافت نشد",
                };
            }
            const privileged = isCoursePrivileged(course, user);
            if (course.publishedAt === null && !privileged) {
                return {
                    status: 404,
                    message: "دوره ای یافت نشد",
                };
            }
            const isEnrolled = user && !privileged
                ? Boolean(yield user_repository_1.UserRepository.findUserCourseEnrollment(user.id, courseId))
                : false;
            const sections = course.sections.map((section) => ({
                id: section.id,
                title: section.title,
                description: section.description,
                coverImg: section.coverImg,
                position: section.position,
                lessons: section.lessons
                    .filter((lesson) => privileged || lesson.processState === client_1.LessonProcessState.READY)
                    .map((lesson) => {
                    var _a, _b, _c;
                    const progress = (_a = lesson.progress) === null || _a === void 0 ? void 0 : _a[0];
                    const locked = !(privileged || isEnrolled || lesson.isPreview);
                    return {
                        id: lesson.id,
                        title: lesson.title,
                        description: lesson.description,
                        coverImg: lesson.coverImg,
                        position: lesson.position,
                        durationSec: lesson.durationSec,
                        isPreview: lesson.isPreview,
                        locked,
                        positionSec: (_b = progress === null || progress === void 0 ? void 0 : progress.positionSec) !== null && _b !== void 0 ? _b : 0,
                        completedAt: (_c = progress === null || progress === void 0 ? void 0 : progress.completedAt) !== null && _c !== void 0 ? _c : null,
                    };
                }),
            }));
            return {
                status: 200,
                sections,
            };
        });
    }
    /**
     * Authorizes lesson playback via canPlay and returns a short-lived signed
     * manifest URL containing a 10-minute JWT playback ticket.
     */
    static createPlaybackSession(courseId, lessonId, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const lesson = yield playback_repository_1.PlaybackRepository.findLessonForPlayback(lessonId);
            const denial = yield checkLessonAccess(lesson, courseId, user);
            if (denial) {
                return denial;
            }
            const { token, expiresAt } = (0, playbackTicket_1.signPlaybackTicket)({
                cid: courseId,
                lid: lessonId,
                uid: user === null || user === void 0 ? void 0 : user.id,
                prv: lesson.isPreview,
            });
            const manifestUrl = buildBackendUrl(`/course/${courseId}/lesson/${lessonId}/manifest?t=${encodeURIComponent(token)}`);
            return {
                status: 200,
                manifestUrl,
                expiresAt,
            };
        });
    }
    /**
     * Verifies the playback ticket, fetches master.m3u8 from the private Arvan
     * bucket, and rewrites key and segment URIs for direct client streaming.
     */
    static getLessonManifest(courseId, lessonId, token) {
        return __awaiter(this, void 0, void 0, function* () {
            const ticketCheck = verifyRouteTicket(token, courseId, lessonId);
            if ("status" in ticketCheck) {
                return ticketCheck;
            }
            const lesson = yield playback_repository_1.PlaybackRepository.findLessonForPlayback(lessonId);
            const denial = yield authorizeLessonForTicket(lesson, courseId, ticketCheck.payload);
            if (denial) {
                return denial;
            }
            const normalizedPrefix = lesson.assetPrefix.trim().replace(/^\/+|\/+$/g, "");
            const rawManifest = yield (0, arvanStorage_1.getPrivateObjectText)(`${normalizedPrefix}/master.m3u8`);
            if (rawManifest === null) {
                return {
                    status: 404,
                    message: "فایل پخش یافت نشد",
                };
            }
            const keyUri = buildBackendUrl(`/course/${courseId}/lesson/${lessonId}/key?t=${encodeURIComponent(token)}`);
            const manifest = (0, arvanStorage_1.rewriteHlsManifest)(rawManifest, {
                assetPrefix: normalizedPrefix,
                keyUri,
            });
            return {
                status: 200,
                manifest,
            };
        });
    }
    /**
     * Verifies the playback ticket and live lesson access, unwraps the lesson's
     * 16-byte AES-128 key from LessonKey, and returns the raw key buffer.
     */
    static getLessonKey(courseId, lessonId, token) {
        return __awaiter(this, void 0, void 0, function* () {
            const ticketCheck = verifyRouteTicket(token, courseId, lessonId);
            if ("status" in ticketCheck) {
                return ticketCheck;
            }
            const lesson = yield playback_repository_1.PlaybackRepository.findLessonKeyForPlayback(lessonId);
            const denial = yield authorizeLessonForTicket(lesson, courseId, ticketCheck.payload);
            if (denial) {
                return denial;
            }
            if (!lesson.key) {
                return {
                    status: 404,
                    message: "کلید پخش یافت نشد",
                };
            }
            const key = (0, lessonKeyCrypto_1.unwrapLessonKey)(lesson.key);
            return {
                status: 200,
                key,
            };
        });
    }
    /**
     * Authorizes lesson access via canPlay, clamps/evaluates the playback
     * position against durationSec, and upserts LessonProgress.
     */
    static updateLessonProgress(courseId, lessonId, user, rawPositionSec) {
        return __awaiter(this, void 0, void 0, function* () {
            const lesson = yield playback_repository_1.PlaybackRepository.findLessonForPlayback(lessonId);
            const denial = yield checkLessonAccess(lesson, courseId, user);
            if (denial) {
                return denial;
            }
            const { positionSec, completed } = evaluateLessonProgress(rawPositionSec, lesson.durationSec);
            yield playback_repository_1.PlaybackRepository.upsertLessonProgress(user.id, lessonId, positionSec, completed ? new Date() : undefined);
            return { status: 204 };
        });
    }
}
exports.PlaybackService = PlaybackService;
//# sourceMappingURL=playback.service.js.map