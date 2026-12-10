"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PipelineFailSchema = exports.PipelineCompleteSchema = void 0;
const zod_1 = require("zod");
exports.PipelineCompleteSchema = zod_1.z.object({
    durationSec: zod_1.z
        .number({
        required_error: "durationSec is required",
        invalid_type_error: "durationSec must be a number",
    })
        .int("durationSec must be an integer")
        .min(0, "durationSec cannot be negative"),
    assetPrefix: zod_1.z
        .string({
        required_error: "assetPrefix is required",
        invalid_type_error: "assetPrefix must be a string",
    })
        .trim()
        .min(1, "assetPrefix cannot be empty"),
    rawKeyBase64: zod_1.z
        .string({
        required_error: "rawKeyBase64 is required",
        invalid_type_error: "rawKeyBase64 must be a string",
    })
        .trim()
        .min(1, "rawKeyBase64 cannot be empty"),
});
exports.PipelineFailSchema = zod_1.z.object({
    failureInfo: zod_1.z
        .string({
        required_error: "failureInfo is required",
        invalid_type_error: "failureInfo must be a string",
    })
        .trim()
        .min(1, "failureInfo cannot be empty")
        .max(2000, "failureInfo cannot exceed 2000 characters"),
});
//# sourceMappingURL=Pipeline.js.map