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
exports.AuthoringService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const client_1 = require("@prisma/client");
const authoring_repository_1 = require("../repositories/authoring.repository");
const playback_service_1 = require("./playback.service");
const arvanStorage_1 = require("../../utils/arvanStorage");
const CONTENT_TYPE_EXTENSIONS = {
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/x-matroska": "mkv",
    "video/webm": "webm",
};
const PUBLIC_MEDIA_EXTENSIONS = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/avif": "avif",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
};
const UPLOAD_URL_TTL_SEC = 900;
function isUniqueConstraintError(err) {
    return (typeof err === "object" &&
        err !== null &&
        err.code === "P2002");
}
function requireCourseOwner(courseId, user) {
    return __awaiter(this, void 0, void 0, function* () {
        const course = yield authoring_repository_1.AuthoringRepository.findCourseOwnership(courseId);
        if (!course || course.deletedAt !== null) {
            return { status: 404, message: "دوره ای یافت نشد" };
        }
        if (!(0, playback_service_1.isCoursePrivileged)(course, user)) {
            return { status: 403, message: "دسترسی غیرمجاز" };
        }
        return null;
    });
}
function requireSectionInCourse(courseId, sectionId) {
    return __awaiter(this, void 0, void 0, function* () {
        const section = yield authoring_repository_1.AuthoringRepository.findSectionInCourse(sectionId);
        if (!section || section.deletedAt !== null || section.courseId !== courseId) {
            return {
                error: { status: 404, message: "بخش یافت نشد" },
                section: null,
            };
        }
        return { error: null, section };
    });
}
function requireLessonInCourse(courseId, lessonId) {
    return __awaiter(this, void 0, void 0, function* () {
        const lesson = yield authoring_repository_1.AuthoringRepository.findLessonInCourse(lessonId);
        if (!lesson ||
            lesson.deletedAt !== null ||
            lesson.section.deletedAt !== null ||
            lesson.section.courseId !== courseId) {
            return {
                error: { status: 404, message: "درس یافت نشد" },
                lesson: null,
            };
        }
        return { error: null, lesson };
    });
}
class AuthoringService {
    static createSection(courseId, data, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const denial = yield requireCourseOwner(courseId, user);
            if (denial)
                return denial;
            const section = yield authoring_repository_1.AuthoringRepository.createSection(courseId, data);
            return { status: 201, section };
        });
    }
    static updateSection(courseId, sectionId, data, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const denial = yield requireCourseOwner(courseId, user);
            if (denial)
                return denial;
            const { error } = yield requireSectionInCourse(courseId, sectionId);
            if (error)
                return error;
            const section = yield authoring_repository_1.AuthoringRepository.updateSection(sectionId, Object.assign(Object.assign(Object.assign(Object.assign({}, (data.title !== undefined ? { title: data.title } : {})), (data.description !== undefined
                ? { description: data.description }
                : {})), (data.coverImg !== undefined ? { coverImg: data.coverImg } : {})), (data.position !== undefined ? { position: data.position } : {})));
            return { status: 200, section };
        });
    }
    static deleteSection(courseId, sectionId, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const denial = yield requireCourseOwner(courseId, user);
            if (denial)
                return denial;
            const { error } = yield requireSectionInCourse(courseId, sectionId);
            if (error)
                return error;
            yield authoring_repository_1.AuthoringRepository.softDeleteSection(sectionId);
            return { status: 200, success: true };
        });
    }
    static createLesson(courseId, sectionId, data, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const denial = yield requireCourseOwner(courseId, user);
            if (denial)
                return denial;
            const { error } = yield requireSectionInCourse(courseId, sectionId);
            if (error)
                return error;
            const lesson = yield authoring_repository_1.AuthoringRepository.createLesson(sectionId, data);
            return { status: 201, lesson };
        });
    }
    static updateLesson(courseId, lessonId, data, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const denial = yield requireCourseOwner(courseId, user);
            if (denial)
                return denial;
            const { error } = yield requireLessonInCourse(courseId, lessonId);
            if (error)
                return error;
            const lesson = yield authoring_repository_1.AuthoringRepository.updateLesson(lessonId, Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({}, (data.title !== undefined ? { title: data.title } : {})), (data.description !== undefined
                ? { description: data.description }
                : {})), (data.coverImg !== undefined ? { coverImg: data.coverImg } : {})), (data.position !== undefined ? { position: data.position } : {})), (data.isPreview !== undefined ? { isPreview: data.isPreview } : {})));
            return { status: 200, lesson };
        });
    }
    static deleteLesson(courseId, lessonId, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const denial = yield requireCourseOwner(courseId, user);
            if (denial)
                return denial;
            const { error } = yield requireLessonInCourse(courseId, lessonId);
            if (error)
                return error;
            yield authoring_repository_1.AuthoringRepository.softDeleteLesson(lessonId);
            return { status: 200, success: true };
        });
    }
    static createLessonUploadUrl(courseId, lessonId, input, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const denial = yield requireCourseOwner(courseId, user);
            if (denial)
                return denial;
            const { error, lesson } = yield requireLessonInCourse(courseId, lessonId);
            if (error)
                return error;
            if (lesson.processState === client_1.LessonProcessState.PROCESSING) {
                return {
                    status: 409,
                    message: "ویدیو در حال پردازش است",
                };
            }
            const ext = CONTENT_TYPE_EXTENSIONS[input.contentType];
            const masterKey = `masters/${courseId}/${lessonId}.${ext}`;
            yield authoring_repository_1.AuthoringRepository.updateLesson(lessonId, { masterKey });
            const uploadUrl = (0, arvanStorage_1.createPresignedPutUrl)(masterKey, input.contentType, UPLOAD_URL_TTL_SEC);
            return {
                status: 200,
                uploadUrl,
                masterKey,
                expiresInSec: UPLOAD_URL_TTL_SEC,
            };
        });
    }
    static createPublicMediaUploadUrl(input, user) {
        return __awaiter(this, void 0, void 0, function* () {
            if (input.scope === "course" && input.courseId !== undefined) {
                const denial = yield requireCourseOwner(input.courseId, user);
                if (denial)
                    return denial;
            }
            const prefix = (0, arvanStorage_1.getPublicMediaPrefix)();
            const ext = PUBLIC_MEDIA_EXTENSIONS[input.contentType];
            const token = crypto_1.default.randomBytes(12).toString("hex");
            const objectKey = input.scope === "instructor"
                ? `${prefix}/instructors/${user.id}/${token}.${ext}`
                : input.courseId !== undefined
                    ? `${prefix}/courses/${input.courseId}/${token}.${ext}`
                    : `${prefix}/courses/drafts/${user.id}/${token}.${ext}`;
            const uploadUrl = (0, arvanStorage_1.createPublicPresignedPutUrl)(objectKey, input.contentType, UPLOAD_URL_TTL_SEC);
            const publicUrl = (0, arvanStorage_1.getPublicObjectUrl)(objectKey);
            return {
                status: 200,
                uploadUrl,
                publicUrl,
                objectKey,
                expiresInSec: UPLOAD_URL_TTL_SEC,
            };
        });
    }
    static markLessonUploaded(courseId, lessonId, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const denial = yield requireCourseOwner(courseId, user);
            if (denial)
                return denial;
            const { error, lesson } = yield requireLessonInCourse(courseId, lessonId);
            if (error)
                return error;
            if (!lesson.masterKey) {
                return {
                    status: 400,
                    message: "ابتدا لینک آپلود را دریافت و فایل را آپلود کنید",
                };
            }
            if (lesson.processState === client_1.LessonProcessState.PROCESSING) {
                return {
                    status: 409,
                    message: "ویدیو در حال پردازش است",
                };
            }
            const updated = yield authoring_repository_1.AuthoringRepository.updateLesson(lessonId, {
                processState: client_1.LessonProcessState.UPLOADED,
                failureInfo: null,
            });
            return { status: 200, lesson: updated };
        });
    }
    static replaceContentBlocks(courseId, input, user) {
        return __awaiter(this, void 0, void 0, function* () {
            const denial = yield requireCourseOwner(courseId, user);
            if (denial)
                return denial;
            const { target, blocks } = input;
            if (target.courseId !== undefined && target.courseId !== courseId) {
                return { status: 404, message: "دوره ای یافت نشد" };
            }
            if (target.sectionId !== undefined) {
                const { error } = yield requireSectionInCourse(courseId, target.sectionId);
                if (error)
                    return error;
            }
            if (target.lessonId !== undefined) {
                const { error } = yield requireLessonInCourse(courseId, target.lessonId);
                if (error)
                    return error;
            }
            const saved = yield authoring_repository_1.AuthoringRepository.replaceContentBlocks(target, blocks);
            return { status: 200, blocks: saved };
        });
    }
    static listStyles() {
        return __awaiter(this, void 0, void 0, function* () {
            return authoring_repository_1.AuthoringRepository.findAllStyles();
        });
    }
    static createStyle(data) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const style = yield authoring_repository_1.AuthoringRepository.createStyle(data);
                return { status: 201, style };
            }
            catch (err) {
                if (isUniqueConstraintError(err)) {
                    return {
                        status: 409,
                        message: "سبک با این نام یا شناسه قبلا ثبت شده است",
                    };
                }
                throw err;
            }
        });
    }
    static updateStyle(styleId, data) {
        return __awaiter(this, void 0, void 0, function* () {
            const existing = yield authoring_repository_1.AuthoringRepository.findStyleById(styleId);
            if (!existing) {
                return { status: 404, message: "سبک یافت نشد" };
            }
            try {
                const style = yield authoring_repository_1.AuthoringRepository.updateStyle(styleId, Object.assign(Object.assign({}, (data.name !== undefined ? { name: data.name } : {})), (data.slug !== undefined ? { slug: data.slug } : {})));
                return { status: 200, style };
            }
            catch (err) {
                if (isUniqueConstraintError(err)) {
                    return {
                        status: 409,
                        message: "سبک با این نام یا شناسه قبلا ثبت شده است",
                    };
                }
                throw err;
            }
        });
    }
    static deleteStyle(styleId) {
        return __awaiter(this, void 0, void 0, function* () {
            const existing = yield authoring_repository_1.AuthoringRepository.findStyleById(styleId);
            if (!existing) {
                return { status: 404, message: "سبک یافت نشد" };
            }
            yield authoring_repository_1.AuthoringRepository.deleteStyle(styleId);
            return { status: 200, success: true };
        });
    }
    static getInstructorProfile(userId) {
        return __awaiter(this, void 0, void 0, function* () {
            const profile = yield authoring_repository_1.AuthoringRepository.findInstructorProfile(userId);
            if (!profile) {
                return { status: 404, message: "پروفایل مدرس یافت نشد" };
            }
            return { status: 200, profile };
        });
    }
    static upsertInstructorProfile(userId, data) {
        return __awaiter(this, void 0, void 0, function* () {
            const profile = yield authoring_repository_1.AuthoringRepository.upsertInstructorProfile(userId, data);
            return { status: 200, profile };
        });
    }
}
exports.AuthoringService = AuthoringService;
//# sourceMappingURL=authoring.service.js.map