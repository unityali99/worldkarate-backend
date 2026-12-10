"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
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
const requireAdmin_1 = require("../../middleware/requireAdmin");
const validate_1 = require("../../middleware/validate");
const asyncHandler_1 = require("../../middleware/asyncHandler");
const Course_1 = __importStar(require("../../schemas/Course"));
const LessonProgress_1 = __importDefault(require("../../schemas/LessonProgress"));
const router = (0, express_1.Router)();
// Public course fetching
router.get("/fetch-course", (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.getAll));
router.get("/fetch-course/:courseId", optionalAuthorization_1.optionalAuthorization, (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.getById));
// Course outline & protected video playback ticket
router.get("/course/:id/outline", optionalAuthorization_1.optionalAuthorization, (0, asyncHandler_1.asyncHandler)(playback_controller_1.PlaybackController.getOutline));
router.get("/course/:id/lesson/:lessonId/playback", optionalAuthorization_1.optionalAuthorization, (0, asyncHandler_1.asyncHandler)(playback_controller_1.PlaybackController.getPlayback));
router.get("/course/:id/lesson/:lessonId/manifest", (0, asyncHandler_1.asyncHandler)(playback_controller_1.PlaybackController.getManifest));
router.get("/course/:id/lesson/:lessonId/key", (0, asyncHandler_1.asyncHandler)(playback_controller_1.PlaybackController.getKey));
router.put("/course/:id/lesson/:lessonId/progress", authorization_1.authorization, (0, validate_1.validate)(LessonProgress_1.default), (0, asyncHandler_1.asyncHandler)(playback_controller_1.PlaybackController.updateProgress));
// Admin / Instructor course management
router.get("/instructor/courses", authorization_1.authorization, adminAuth_1.adminAuth, (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.getManageable));
router.post("/create-course", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Course_1.default), (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.create));
router.patch("/course/:id", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Course_1.CourseUpdateSchema), (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.update));
router.post("/course/:id/publish", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Course_1.CoursePublishSchema), (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.publish));
router.delete("/delete-course/:courseId", authorization_1.authorization, adminAuth_1.adminAuth, (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.delete));
router.get("/admin/fetch-course/:email", authorization_1.authorization, requireAdmin_1.requireAdmin, (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.getAdminCoursesByEmail));
// User enrolled courses
router.get("/user/fetch-course", authorization_1.authorization, (0, asyncHandler_1.asyncHandler)(course_controller_1.CourseController.getUserCourses));
exports.default = router;
//# sourceMappingURL=course.routes.js.map