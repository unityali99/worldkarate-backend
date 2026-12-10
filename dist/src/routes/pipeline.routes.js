"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const pipeline_controller_1 = require("../controllers/pipeline.controller");
const pipelineAuth_1 = require("../../middleware/pipelineAuth");
const validate_1 = require("../../middleware/validate");
const asyncHandler_1 = require("../../middleware/asyncHandler");
const Pipeline_1 = require("../../schemas/Pipeline");
const router = (0, express_1.Router)();
router.get("/pipeline/pending", pipelineAuth_1.pipelineAuth, (0, asyncHandler_1.asyncHandler)(pipeline_controller_1.PipelineController.listPending));
router.post("/pipeline/claim/:lessonId", pipelineAuth_1.pipelineAuth, (0, asyncHandler_1.asyncHandler)(pipeline_controller_1.PipelineController.claim));
router.post("/pipeline/complete/:lessonId", pipelineAuth_1.pipelineAuth, (0, validate_1.validate)(Pipeline_1.PipelineCompleteSchema), (0, asyncHandler_1.asyncHandler)(pipeline_controller_1.PipelineController.complete));
router.post("/pipeline/fail/:lessonId", pipelineAuth_1.pipelineAuth, (0, validate_1.validate)(Pipeline_1.PipelineFailSchema), (0, asyncHandler_1.asyncHandler)(pipeline_controller_1.PipelineController.fail));
exports.default = router;
//# sourceMappingURL=pipeline.routes.js.map