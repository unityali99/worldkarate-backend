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
exports.AuthoringController = void 0;
const authoring_service_1 = require("../services/authoring.service");
function parsePositiveInt(raw) {
    if (!raw || !/^\d+$/.test(raw)) {
        return null;
    }
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : null;
}
class AuthoringController {
    static createSection(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            if (courseId === null) {
                return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.createSection(courseId, req.body, req.user);
            if (result.status !== 201) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(201).json({ section: result.section });
        });
    }
    static updateSection(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            const sectionId = parsePositiveInt(req.params.sectionId);
            if (courseId === null || sectionId === null) {
                return res.status(400).json({ message: "شناسه نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.updateSection(courseId, sectionId, req.body, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ section: result.section });
        });
    }
    static deleteSection(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            const sectionId = parsePositiveInt(req.params.sectionId);
            if (courseId === null || sectionId === null) {
                return res.status(400).json({ message: "شناسه نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.deleteSection(courseId, sectionId, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ success: true });
        });
    }
    static createLesson(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            const sectionId = parsePositiveInt(req.params.sectionId);
            if (courseId === null || sectionId === null) {
                return res.status(400).json({ message: "شناسه نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.createLesson(courseId, sectionId, req.body, req.user);
            if (result.status !== 201) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(201).json({ lesson: result.lesson });
        });
    }
    static updateLesson(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            const lessonId = parsePositiveInt(req.params.lessonId);
            if (courseId === null || lessonId === null) {
                return res.status(400).json({ message: "شناسه نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.updateLesson(courseId, lessonId, req.body, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ lesson: result.lesson });
        });
    }
    static deleteLesson(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            const lessonId = parsePositiveInt(req.params.lessonId);
            if (courseId === null || lessonId === null) {
                return res.status(400).json({ message: "شناسه نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.deleteLesson(courseId, lessonId, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ success: true });
        });
    }
    static createLessonUploadUrl(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            const lessonId = parsePositiveInt(req.params.lessonId);
            if (courseId === null || lessonId === null) {
                return res.status(400).json({ message: "شناسه نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.createLessonUploadUrl(courseId, lessonId, req.body, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({
                uploadUrl: result.uploadUrl,
                masterKey: result.masterKey,
                expiresInSec: result.expiresInSec,
            });
        });
    }
    static createPublicMediaUploadUrl(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const result = yield authoring_service_1.AuthoringService.createPublicMediaUploadUrl(req.body, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({
                uploadUrl: result.uploadUrl,
                publicUrl: result.publicUrl,
                objectKey: result.objectKey,
                expiresInSec: result.expiresInSec,
            });
        });
    }
    static markLessonUploaded(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            const lessonId = parsePositiveInt(req.params.lessonId);
            if (courseId === null || lessonId === null) {
                return res.status(400).json({ message: "شناسه نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.markLessonUploaded(courseId, lessonId, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ lesson: result.lesson });
        });
    }
    static replaceBlocks(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            if (courseId === null) {
                return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.replaceContentBlocks(courseId, req.body, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ blocks: result.blocks });
        });
    }
    static listStyles(_req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const styles = yield authoring_service_1.AuthoringService.listStyles();
            return res.status(200).json(styles);
        });
    }
    static createStyle(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const result = yield authoring_service_1.AuthoringService.createStyle(req.body);
            if (result.status !== 201) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(201).json({ style: result.style });
        });
    }
    static updateStyle(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const styleId = parsePositiveInt(req.params.styleId);
            if (styleId === null) {
                return res.status(400).json({ message: "شناسه سبک نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.updateStyle(styleId, req.body);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ style: result.style });
        });
    }
    static deleteStyle(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const styleId = parsePositiveInt(req.params.styleId);
            if (styleId === null) {
                return res.status(400).json({ message: "شناسه سبک نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.deleteStyle(styleId);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ success: true });
        });
    }
    static getInstructorProfile(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const userId = parsePositiveInt(req.params.id);
            if (userId === null) {
                return res.status(400).json({ message: "شناسه مدرس نامعتبر است" });
            }
            const result = yield authoring_service_1.AuthoringService.getInstructorProfile(userId);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ profile: result.profile });
        });
    }
    static upsertInstructorProfile(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const result = yield authoring_service_1.AuthoringService.upsertInstructorProfile(req.user.id, req.body);
            return res.status(200).json({ profile: result.profile });
        });
    }
}
exports.AuthoringController = AuthoringController;
//# sourceMappingURL=authoring.controller.js.map