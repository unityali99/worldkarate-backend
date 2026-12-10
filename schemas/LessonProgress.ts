import { z } from "zod";

const LessonProgressSchema = z.object({
  positionSec: z
    .number({
      required_error: "positionSec is required",
      invalid_type_error: "positionSec must be a number",
    })
    .finite("positionSec must be a finite number")
    .min(0, "positionSec cannot be negative"),
});

export type LessonProgressInput = z.infer<typeof LessonProgressSchema>;

export default LessonProgressSchema;
