import { Router } from "express";
import { AuthoringController } from "../controllers/authoring.controller";
import { authorization } from "../../middleware/authorization";
import { adminAuth } from "../../middleware/adminAuth";
import { requireAdmin } from "../../middleware/requireAdmin";
import { validate } from "../../middleware/validate";
import { asyncHandler } from "../../middleware/asyncHandler";
import {
  ContentBlocksReplaceSchema,
  InstructorProfileSchema,
  LessonCreateSchema,
  LessonUpdateSchema,
  LessonUploadUrlSchema,
  PublicMediaUploadUrlSchema,
  SectionCreateSchema,
  SectionUpdateSchema,
  StyleCreateSchema,
  StyleUpdateSchema,
} from "../../schemas/Authoring";

const router = Router();

// Sections CRUD (owner instructor or admin)
router.post(
  "/course/:id/sections",
  authorization,
  adminAuth,
  validate(SectionCreateSchema),
  asyncHandler(AuthoringController.createSection),
);
router.patch(
  "/course/:id/sections/:sectionId",
  authorization,
  adminAuth,
  validate(SectionUpdateSchema),
  asyncHandler(AuthoringController.updateSection),
);
router.delete(
  "/course/:id/sections/:sectionId",
  authorization,
  adminAuth,
  asyncHandler(AuthoringController.deleteSection),
);

// Lessons CRUD & raw upload handoff to M5 pipeline
router.post(
  "/course/:id/sections/:sectionId/lessons",
  authorization,
  adminAuth,
  validate(LessonCreateSchema),
  asyncHandler(AuthoringController.createLesson),
);
router.patch(
  "/course/:id/lessons/:lessonId",
  authorization,
  adminAuth,
  validate(LessonUpdateSchema),
  asyncHandler(AuthoringController.updateLesson),
);
router.delete(
  "/course/:id/lessons/:lessonId",
  authorization,
  adminAuth,
  asyncHandler(AuthoringController.deleteLesson),
);
router.post(
  "/course/:id/lessons/:lessonId/upload-url",
  authorization,
  adminAuth,
  validate(LessonUploadUrlSchema),
  asyncHandler(AuthoringController.createLessonUploadUrl),
);
router.post(
  "/course/:id/lessons/:lessonId/upload-complete",
  authorization,
  adminAuth,
  asyncHandler(AuthoringController.markLessonUploaded),
);

// Public media direct upload pre-sign (instructors & admins)
router.post(
  "/media/upload-url",
  authorization,
  adminAuth,
  validate(PublicMediaUploadUrlSchema),
  asyncHandler(AuthoringController.createPublicMediaUploadUrl),
);

// Article ContentBlocks
router.put(
  "/course/:id/blocks",
  authorization,
  adminAuth,
  validate(ContentBlocksReplaceSchema),
  asyncHandler(AuthoringController.replaceBlocks),
);

// Karate styles (public read, admin write)
router.get("/styles", asyncHandler(AuthoringController.listStyles));
router.post(
  "/styles",
  authorization,
  requireAdmin,
  validate(StyleCreateSchema),
  asyncHandler(AuthoringController.createStyle),
);
router.patch(
  "/styles/:styleId",
  authorization,
  requireAdmin,
  validate(StyleUpdateSchema),
  asyncHandler(AuthoringController.updateStyle),
);
router.delete(
  "/styles/:styleId",
  authorization,
  requireAdmin,
  asyncHandler(AuthoringController.deleteStyle),
);

// Instructor biography profile
router.get(
  "/instructors/:id/profile",
  asyncHandler(AuthoringController.getInstructorProfile),
);
router.put(
  "/instructor/profile",
  authorization,
  adminAuth,
  validate(InstructorProfileSchema),
  asyncHandler(AuthoringController.upsertInstructorProfile),
);

export default router;
