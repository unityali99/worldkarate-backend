"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const course_controller_1 = require("../controllers/course.controller");
const playback_controller_1 = require("../controllers/playback.controller");
const authorization_1 = require("../../middleware/authorization");
const optionalAuthorization_1 = require("../../middleware/optionalAuthorization");
const adminAuth_1 = require("../../middleware/adminAuth");
const validate_1 = require("../../middleware/validate");
const asyncHandler_1 = require("../../middleware/asyncHandler");
const Course_1 = __importDefault(require("../../schemas/Course"));
const LessonProgress_1 = __importDefault(require("../../schemas/LessonProgress"));
const router = (0, express_1.Router)();
// Public course fetching
router.get("/fetch-course", (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.getAll));
router.get("/fetch-course/:courseId", (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.getById));
// Course outline & protected video playback ticket
router.get("/course/:id/outline", optionalAuthorization_1.optionalAuthorization, (0, asyncHandler_1.asyncHandler)(playback_controller_1.PlaybackController.getOutline));
router.get("/course/:id/lesson/:lessonId/playback", optionalAuthorization_1.optionalAuthorization, (0, asyncHandler_1.asyncHandler)(playback_controller_1.PlaybackController.getPlayback));
router.get("/course/:id/lesson/:lessonId/manifest", (0, asyncHandler_1.asyncHandler)(playback_controller_1.PlaybackController.getManifest));
router.get("/course/:id/lesson/:lessonId/key", (0, asyncHandler_1.asyncHandler)(playback_controller_1.PlaybackController.getKey));
router.put("/course/:id/lesson/:lessonId/progress", authorization_1.authorization, (0, validate_1.validate)(LessonProgress_1.default), (0, asyncHandler_1.asyncHandler)(playback_controller_1.PlaybackController.updateProgress));
// Admin course management
router.post("/create-course", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Course_1.default), (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.create));
router.delete("/delete-course/:courseId", authorization_1.authorization, adminAuth_1.adminAuth, (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.delete));
router.get("/admin/fetch-course/:email", authorization_1.authorization, adminAuth_1.adminAuth, (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.getAdminCoursesByEmail));
// User enrolled courses
router.get("/user/fetch-course", authorization_1.authorization, (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.getUserCourses));
exports.default = router;
//# sourceMappingURL=course.routes.js.map