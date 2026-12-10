import { Router } from "express";
import { PipelineController } from "../controllers/pipeline.controller";
import { pipelineAuth } from "../../middleware/pipelineAuth";
import { validate } from "../../middleware/validate";
import { asyncHandler } from "../../middleware/asyncHandler";
import {
  PipelineCompleteSchema,
  PipelineFailSchema,
} from "../../schemas/Pipeline";

const router = Router();

router.get(
  "/pipeline/pending",
  pipelineAuth,
  asyncHandler(PipelineController.listPending),
);
router.post(
  "/pipeline/claim/:lessonId",
  pipelineAuth,
  asyncHandler(PipelineController.claim),
);
router.post(
  "/pipeline/complete/:lessonId",
  pipelineAuth,
  validate(PipelineCompleteSchema),
  asyncHandler(PipelineController.complete),
);
router.post(
  "/pipeline/fail/:lessonId",
  pipelineAuth,
  validate(PipelineFailSchema),
  asyncHandler(PipelineController.fail),
);

export default router;
