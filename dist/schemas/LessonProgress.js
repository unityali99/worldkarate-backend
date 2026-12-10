"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const zod_1 = require("zod");
const LessonProgressSchema = zod_1.z.object({
    positionSec: zod_1.z
        .number({
        required_error: "positionSec is required",
        invalid_type_error: "positionSec must be a number",
    })
        .finite("positionSec must be a finite number")
        .min(0, "positionSec cannot be negative"),
});
exports.default = LessonProgressSchema;
//# sourceMappingURL=LessonProgress.js.map