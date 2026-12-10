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
exports.PipelineController = void 0;
const pipeline_service_1 = require("../services/pipeline.service");
function parsePositiveInt(raw) {
    if (!raw || !/^\d+$/.test(raw)) {
        return null;
    }
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : null;
}
class PipelineController {
    static listPending(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            let courseId;
            if (req.query.courseId !== undefined) {
                const parsed = typeof req.query.courseId === "string"
                    ? parsePositiveInt(req.query.courseId)
                    : null;
                if (parsed === null) {
                    return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
                }
                courseId = parsed;
            }
            const result = yield pipeline_service_1.PipelineService.listPending(courseId);
            return res.status(200).json({ pending: result.pending });
        });
    }
    static claim(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const lessonId = parsePositiveInt(req.params.lessonId);
            if (lessonId === null) {
                return res.status(400).json({ message: "شناسه درس نامعتبر است" });
            }
            const result = yield pipeline_service_1.PipelineService.claimLesson(lessonId);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ lesson: result.lesson });
        });
    }
    static complete(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const lessonId = parsePositiveInt(req.params.lessonId);
            if (lessonId === null) {
                return res.status(400).json({ message: "شناسه درس نامعتبر است" });
            }
            const result = yield pipeline_service_1.PipelineService.completeLesson(lessonId, req.body);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ success: true });
        });
    }
    static fail(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const lessonId = parsePositiveInt(req.params.lessonId);
            if (lessonId === null) {
                return res.status(400).json({ message: "شناسه درس نامعتبر است" });
            }
            const result = yield pipeline_service_1.PipelineService.failLesson(lessonId, req.body.failureInfo);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ success: true });
        });
    }
}
exports.PipelineController = PipelineController;
//# sourceMappingURL=pipeline.controller.js.map