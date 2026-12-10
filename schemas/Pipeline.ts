import { z } from "zod";

export const PipelineCompleteSchema = z.object({
  durationSec: z
    .number({
      required_error: "durationSec is required",
      invalid_type_error: "durationSec must be a number",
    })
    .int("durationSec must be an integer")
    .min(0, "durationSec cannot be negative"),
  assetPrefix: z
    .string({
      required_error: "assetPrefix is required",
      invalid_type_error: "assetPrefix must be a string",
    })
    .trim()
    .min(1, "assetPrefix cannot be empty"),
  rawKeyBase64: z
    .string({
      required_error: "rawKeyBase64 is required",
      invalid_type_error: "rawKeyBase64 must be a string",
    })
    .trim()
    .min(1, "rawKeyBase64 cannot be empty"),
});

export const PipelineFailSchema = z.object({
  failureInfo: z
    .string({
      required_error: "failureInfo is required",
      invalid_type_error: "failureInfo must be a string",
    })
    .trim()
    .min(1, "failureInfo cannot be empty")
    .max(2000, "failureInfo cannot exceed 2000 characters"),
});

export type PipelineCompleteInput = z.infer<typeof PipelineCompleteSchema>;
export type PipelineFailInput = z.infer<typeof PipelineFailSchema>;
