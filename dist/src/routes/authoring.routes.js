"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const authoring_controller_1 = require("../controllers/authoring.controller");
const authorization_1 = require("../../middleware/authorization");
const adminAuth_1 = require("../../middleware/adminAuth");
const requireAdmin_1 = require("../../middleware/requireAdmin");
const validate_1 = require("../../middleware/validate");
const asyncHandler_1 = require("../../middleware/asyncHandler");
const Authoring_1 = require("../../schemas/Authoring");
const router = (0, express_1.Router)();
// Sections CRUD (owner instructor or admin)
router.post("/course/:id/sections", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Authoring_1.SectionCreateSchema), (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.createSection));
router.patch("/course/:id/sections/:sectionId", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Authoring_1.SectionUpdateSchema), (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.updateSection));
router.delete("/course/:id/sections/:sectionId", authorization_1.authorization, adminAuth_1.adminAuth, (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.deleteSection));
// Lessons CRUD & raw upload handoff to M5 pipeline
router.post("/course/:id/sections/:sectionId/lessons", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Authoring_1.LessonCreateSchema), (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.createLesson));
router.patch("/course/:id/lessons/:lessonId", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Authoring_1.LessonUpdateSchema), (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.updateLesson));
router.delete("/course/:id/lessons/:lessonId", authorization_1.authorization, adminAuth_1.adminAuth, (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.deleteLesson));
router.post("/course/:id/lessons/:lessonId/upload-url", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Authoring_1.LessonUploadUrlSchema), (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.createLessonUploadUrl));
router.post("/course/:id/lessons/:lessonId/upload-complete", authorization_1.authorization, adminAuth_1.adminAuth, (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.markLessonUploaded));
// Public media direct upload pre-sign (instructors & admins)
router.post("/media/upload-url", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Authoring_1.PublicMediaUploadUrlSchema), (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.createPublicMediaUploadUrl));
// Article ContentBlocks
router.put("/course/:id/blocks", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Authoring_1.ContentBlocksReplaceSchema), (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.replaceBlocks));
// Karate styles (public read, admin write)
router.get("/styles", (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.listStyles));
router.post("/styles", authorization_1.authorization, requireAdmin_1.requireAdmin, (0, validate_1.validate)(Authoring_1.StyleCreateSchema), (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.createStyle));
router.patch("/styles/:styleId", authorization_1.authorization, requireAdmin_1.requireAdmin, (0, validate_1.validate)(Authoring_1.StyleUpdateSchema), (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.updateStyle));
router.delete("/styles/:styleId", authorization_1.authorization, requireAdmin_1.requireAdmin, (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.deleteStyle));
// Instructor biography profile
router.get("/instructors/:id/profile", (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.getInstructorProfile));
router.put("/instructor/profile", authorization_1.authorization, adminAuth_1.adminAuth, (0, validate_1.validate)(Authoring_1.InstructorProfileSchema), (0, asyncHandler_1.asyncHandler)(authoring_controller_1.AuthoringController.upsertInstructorProfile));
exports.default = router;
//# sourceMappingURL=authoring.routes.js.map