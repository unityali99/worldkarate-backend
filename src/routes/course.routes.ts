import { Router } from "express";
import { CourseController } from "../controllers/course.controller";
import { PlaybackController } from "../controllers/playback.controller";
import { authorization } from "../../middleware/authorization";
import { optionalAuthorization } from "../../middleware/optionalAuthorization";
import { adminAuth } from "../../middleware/adminAuth";
import { validate } from "../../middleware/validate";
import { asyncHandler } from "../../middleware/asyncHandler";
import Course from "../../schemas/Course";
import LessonProgressSchema from "../../schemas/LessonProgress";

const router = Router();

// Public course fetching
router.get("/fetch-course", asyncHandler(CourseController.getAll));
router.get("/fetch-course/:courseId", asyncHandler(CourseController.getById));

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

// Admin course management
router.post(
  "/create-course",
  authorization,
  adminAuth,
  validate(Course),
  asyncHandler(CourseController.create),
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
  adminAuth,
  asyncHandler(CourseController.getAdminCoursesByEmail),
);

// User enrolled courses
router.get(
  "/user/fetch-course",
  authorization,
  asyncHandler(CourseController.getUserCourses),
);

export default router;
