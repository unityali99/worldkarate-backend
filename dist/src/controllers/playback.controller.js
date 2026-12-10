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
exports.PlaybackController = void 0;
const playback_service_1 = require("../services/playback.service");
function parsePositiveInt(raw) {
    if (!raw || !/^\d+$/.test(raw)) {
        return null;
    }
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : null;
}
function parseCourseAndLessonIds(req) {
    const courseId = parsePositiveInt(req.params.id);
    const lessonId = parsePositiveInt(req.params.lessonId);
    if (courseId === null || lessonId === null) {
        return null;
    }
    return { courseId, lessonId };
}
class PlaybackController {
    static getOutline(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            if (courseId === null) {
                return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
            }
            const result = yield playback_service_1.PlaybackService.getCourseOutline(courseId, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ sections: result.sections });
        });
    }
    static getPlayback(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const ids = parseCourseAndLessonIds(req);
            if (!ids) {
                return res
                    .status(400)
                    .json({ message: "شناسه دوره یا درس نامعتبر است" });
            }
            const result = yield playback_service_1.PlaybackService.createPlaybackSession(ids.courseId, ids.lessonId, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({
                manifestUrl: result.manifestUrl,
                expiresAt: result.expiresAt,
            });
        });
    }
    static getManifest(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const ids = parseCourseAndLessonIds(req);
            if (!ids) {
                return res
                    .status(400)
                    .json({ message: "شناسه دوره یا درس نامعتبر است" });
            }
            const token = typeof req.query.t === "string" ? req.query.t : undefined;
            const result = yield playback_service_1.PlaybackService.getLessonManifest(ids.courseId, ids.lessonId, token);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            res.setHeader("Cache-Control", "no-store");
            res.setHeader("Content-Type", "application/vnd.apple.mpegurl");
            return res.status(200).send(result.manifest);
        });
    }
    static getKey(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const ids = parseCourseAndLessonIds(req);
            if (!ids) {
                return res
                    .status(400)
                    .json({ message: "شناسه دوره یا درس نامعتبر است" });
            }
            const token = typeof req.query.t === "string" ? req.query.t : undefined;
            const result = yield playback_service_1.PlaybackService.getLessonKey(ids.courseId, ids.lessonId, token);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            res.setHeader("Cache-Control", "no-store");
            res.setHeader("Content-Type", "application/octet-stream");
            return res.status(200).send(result.key);
        });
    }
    static updateProgress(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const ids = parseCourseAndLessonIds(req);
            if (!ids) {
                return res
                    .status(400)
                    .json({ message: "شناسه دوره یا درس نامعتبر است" });
            }
            const result = yield playback_service_1.PlaybackService.updateLessonProgress(ids.courseId, ids.lessonId, req.user, req.body.positionSec);
            if (result.status !== 204) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(204).end();
        });
    }
}
exports.PlaybackController = PlaybackController;
//# sourceMappingURL=playback.controller.js.map