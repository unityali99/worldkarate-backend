import { BlockType } from "@prisma/client";
import { z } from "zod";

export const SectionCreateSchema = z.object({
  title: z.string({ required_error: "Title is required" }).trim().min(1).max(120),
  description: z.string().trim().max(1000).nullable().optional(),
  coverImg: z.string().trim().min(1).nullable().optional(),
  position: z.number({ required_error: "Position is required" }).int().min(0),
});

export const SectionUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    coverImg: z.string().trim().min(1).nullable().optional(),
    position: z.number().int().min(0).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "حداقل یک فیلد برای ویرایش لازم است",
  });

export const LessonCreateSchema = z.object({
  title: z.string({ required_error: "Title is required" }).trim().min(1).max(120),
  description: z.string().trim().max(2000).nullable().optional(),
  coverImg: z.string().trim().min(1).nullable().optional(),
  position: z.number({ required_error: "Position is required" }).int().min(0),
  isPreview: z.boolean().optional(),
});

export const LessonUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    coverImg: z.string().trim().min(1).nullable().optional(),
    position: z.number().int().min(0).optional(),
    isPreview: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "حداقل یک فیلد برای ویرایش لازم است",
  });

export const LessonUploadUrlSchema = z.object({
  contentType: z.enum(
    ["video/mp4", "video/quicktime", "video/x-matroska", "video/webm"],
    {
      required_error: "contentType is required",
      invalid_type_error: "Unsupported video contentType",
    },
  ),
  fileSizeBytes: z.number().int().positive().optional(),
});

export const ContentBlocksReplaceSchema = z.object({
  target: z
    .object({
      courseId: z.number().int().positive().optional(),
      sectionId: z.number().int().positive().optional(),
      lessonId: z.number().int().positive().optional(),
    })
    .refine(
      (t) =>
        [t.courseId, t.sectionId, t.lessonId].filter((v) => v !== undefined)
          .length === 1,
      {
        message:
          "Exactly one of target.courseId, target.sectionId, or target.lessonId must be set",
      },
    ),
  blocks: z.array(
    z.object({
      type: z.nativeEnum(BlockType),
      body: z.string({ required_error: "Block body is required" }).trim().min(1),
      caption: z.string().trim().max(500).nullable().optional(),
      position: z.number().int().min(0),
    }),
  ),
});

export const StyleCreateSchema = z.object({
  name: z.string({ required_error: "Style name is required" }).trim().min(1).max(60),
  slug: z
    .string({ required_error: "Style slug is required" })
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, or hyphens"),
});

export const StyleUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, or hyphens")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "حداقل یک فیلد برای ویرایش لازم است",
  });

export const InstructorProfileSchema = z.object({
  bio: z.string({ required_error: "Bio is required" }).trim().min(1).max(3000),
  photo: z.string().trim().min(1).nullable().optional(),
  rank: z.string().trim().min(1).max(120).nullable().optional(),
});

export interface SectionCreateInput {
  title: string;
  description?: string | null;
  coverImg?: string | null;
  position: number;
}
export type SectionUpdateInput = z.infer<typeof SectionUpdateSchema>;
export interface LessonCreateInput {
  title: string;
  description?: string | null;
  coverImg?: string | null;
  position: number;
  isPreview?: boolean;
}
export type LessonUpdateInput = z.infer<typeof LessonUpdateSchema>;
export interface LessonUploadUrlInput {
  contentType: "video/mp4" | "video/quicktime" | "video/x-matroska" | "video/webm";
  fileSizeBytes?: number;
}
export interface ContentBlocksReplaceInput {
  target: {
    courseId?: number;
    sectionId?: number;
    lessonId?: number;
  };
  blocks: Array<{
    type: BlockType;
    body: string;
    caption?: string | null;
    position: number;
  }>;
}
export interface StyleCreateInput {
  name: string;
  slug: string;
}
export type StyleUpdateInput = z.infer<typeof StyleUpdateSchema>;
export interface InstructorProfileInput {
  bio: string;
  photo?: string | null;
  rank?: string | null;
}
