import { Router } from "express";
import { CourseController } from "../controllers/course.controller";
import { PlaybackController } from "../controllers/playback.controller";
import { authorization } from "../../middleware/authorization";
import { optionalAuthorization } from "../../middleware/optionalAuthorization";
import { adminAuth } from "../../middleware/adminAuth";
import { requireAdmin } from "../../middleware/requireAdmin";
import { validate } from "../../middleware/validate";
import { asyncHandler } from "../../middleware/asyncHandler";
import Course, {
  CoursePublishSchema,
  CourseUpdateSchema,
} from "../../schemas/Course";
import LessonProgressSchema from "../../schemas/LessonProgress";

const router = Router();

// Public course fetching
router.get("/fetch-course", asyncHandler(CourseController.getAll));
router.get(
  "/fetch-course/:courseId",
  optionalAuthorization,
  asyncHandler(CourseController.getById),
);

// Course outline & protected video playback ticket
router.get(
  "/course/:id/outline",
  optionalAuthorization,
  asyncHandler(PlaybackController.getOutline),
);
router.get(
  "/course/:id/lesson/:lessonId/playback",
  optionalAuthorization,
  asyncHandler(PlaybackController.getPlayback),
);
router.get(
  "/course/:id/lesson/:lessonId/manifest",
  asyncHandler(PlaybackController.getManifest),
);
router.get(
  "/course/:id/lesson/:lessonId/key",
  asyncHandler(PlaybackController.getKey),
);
router.put(
  "/course/:id/lesson/:lessonId/progress",
  authorization,
  validate(LessonProgressSchema),
  asyncHandler(PlaybackController.updateProgress),
);

// Admin / Instructor course management
router.get(
  "/instructor/courses",
  authorization,
  adminAuth,
  asyncHandler(CourseController.getManageable),
);
router.post(
  "/create-course",
  authorization,
  adminAuth,
  validate(Course),
  asyncHandler(CourseController.create),
);
router.patch(
  "/course/:id",
  authorization,
  adminAuth,
  validate(CourseUpdateSchema),
  asyncHandler(CourseController.update),
);
router.post(
  "/course/:id/publish",
  authorization,
  adminAuth,
  validate(CoursePublishSchema),
  asyncHandler(CourseController.publish),
);
router.delete(
  "/delete-course/:courseId",
  authorization,
  adminAuth,
  asyncHandler(CourseController.delete),
);
router.get(
  "/admin/fetch-course/:email",
  authorization,
  requireAdmin,
  asyncHandler(CourseController.getAdminCoursesByEmail),
);

// User enrolled courses
router.get(
  "/user/fetch-course",
  authorization,
  asyncHandler(CourseController.getUserCourses),
);

export default router;
