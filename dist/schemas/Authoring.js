"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InstructorProfileSchema = exports.StyleUpdateSchema = exports.StyleCreateSchema = exports.ContentBlocksReplaceSchema = exports.PublicMediaUploadUrlSchema = exports.PUBLIC_MEDIA_VIDEO_TYPES = exports.PUBLIC_MEDIA_IMAGE_TYPES = exports.LessonUploadUrlSchema = exports.LessonUpdateSchema = exports.LessonCreateSchema = exports.SectionUpdateSchema = exports.SectionCreateSchema = void 0;
const client_1 = require("@prisma/client");
const zod_1 = require("zod");
exports.SectionCreateSchema = zod_1.z.object({
    title: zod_1.z.string({ required_error: "Title is required" }).trim().min(1).max(120),
    description: zod_1.z.string().trim().max(1000).nullable().optional(),
    coverImg: zod_1.z.string().trim().min(1).nullable().optional(),
    position: zod_1.z.number({ required_error: "Position is required" }).int().min(0),
});
exports.SectionUpdateSchema = zod_1.z
    .object({
    title: zod_1.z.string().trim().min(1).max(120).optional(),
    description: zod_1.z.string().trim().max(1000).nullable().optional(),
    coverImg: zod_1.z.string().trim().min(1).nullable().optional(),
    position: zod_1.z.number().int().min(0).optional(),
})
    .refine((data) => Object.keys(data).length > 0, {
    message: "حداقل یک فیلد برای ویرایش لازم است",
});
exports.LessonCreateSchema = zod_1.z.object({
    title: zod_1.z.string({ required_error: "Title is required" }).trim().min(1).max(120),
    description: zod_1.z.string().trim().max(2000).nullable().optional(),
    coverImg: zod_1.z.string().trim().min(1).nullable().optional(),
    position: zod_1.z.number({ required_error: "Position is required" }).int().min(0),
    isPreview: zod_1.z.boolean().optional(),
});
exports.LessonUpdateSchema = zod_1.z
    .object({
    title: zod_1.z.string().trim().min(1).max(120).optional(),
    description: zod_1.z.string().trim().max(2000).nullable().optional(),
    coverImg: zod_1.z.string().trim().min(1).nullable().optional(),
    position: zod_1.z.number().int().min(0).optional(),
    isPreview: zod_1.z.boolean().optional(),
})
    .refine((data) => Object.keys(data).length > 0, {
    message: "حداقل یک فیلد برای ویرایش لازم است",
});
exports.LessonUploadUrlSchema = zod_1.z.object({
    contentType: zod_1.z.enum(["video/mp4", "video/quicktime", "video/x-matroska", "video/webm"], {
        required_error: "contentType is required",
        invalid_type_error: "Unsupported video contentType",
    }),
    fileSizeBytes: zod_1.z.number().int().positive().optional(),
});
exports.PUBLIC_MEDIA_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/avif",
];
exports.PUBLIC_MEDIA_VIDEO_TYPES = [
    "video/mp4",
    "video/webm",
    "video/quicktime",
];
const MAX_PUBLIC_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PUBLIC_VIDEO_BYTES = 200 * 1024 * 1024;
exports.PublicMediaUploadUrlSchema = zod_1.z
    .object({
    scope: zod_1.z.enum(["course", "instructor"], {
        required_error: "scope is required",
        invalid_type_error: "Unsupported media scope",
    }),
    courseId: zod_1.z.number().int().positive().optional(),
    contentType: zod_1.z.enum([...exports.PUBLIC_MEDIA_IMAGE_TYPES, ...exports.PUBLIC_MEDIA_VIDEO_TYPES], {
        required_error: "contentType is required",
        invalid_type_error: "Unsupported public media contentType",
    }),
    fileSizeBytes: zod_1.z.number().int().positive().optional(),
})
    .superRefine((data, ctx) => {
    const isImage = exports.PUBLIC_MEDIA_IMAGE_TYPES.includes(data.contentType);
    if (data.scope === "instructor") {
        if (data.courseId !== undefined) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["courseId"],
                message: "courseId is not allowed for instructor scope",
            });
        }
        if (!isImage) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["contentType"],
                message: "Instructor media must be an image",
            });
        }
    }
    if (data.fileSizeBytes !== undefined) {
        const maxBytes = isImage
            ? MAX_PUBLIC_IMAGE_BYTES
            : MAX_PUBLIC_VIDEO_BYTES;
        if (data.fileSizeBytes > maxBytes) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["fileSizeBytes"],
                message: isImage
                    ? "Image file exceeds 10 MB limit"
                    : "Video file exceeds 200 MB limit",
            });
        }
    }
});
exports.ContentBlocksReplaceSchema = zod_1.z.object({
    target: zod_1.z
        .object({
        courseId: zod_1.z.number().int().positive().optional(),
        sectionId: zod_1.z.number().int().positive().optional(),
        lessonId: zod_1.z.number().int().positive().optional(),
    })
        .refine((t) => [t.courseId, t.sectionId, t.lessonId].filter((v) => v !== undefined)
        .length === 1, {
        message: "Exactly one of target.courseId, target.sectionId, or target.lessonId must be set",
    }),
    blocks: zod_1.z.array(zod_1.z.object({
        type: zod_1.z.nativeEnum(client_1.BlockType),
        body: zod_1.z.string({ required_error: "Block body is required" }).trim().min(1),
        caption: zod_1.z.string().trim().max(500).nullable().optional(),
        position: zod_1.z.number().int().min(0),
    })),
});
exports.StyleCreateSchema = zod_1.z.object({
    name: zod_1.z.string({ required_error: "Style name is required" }).trim().min(1).max(60),
    slug: zod_1.z
        .string({ required_error: "Style slug is required" })
        .trim()
        .min(1)
        .max(60)
        .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, or hyphens"),
});
exports.StyleUpdateSchema = zod_1.z
    .object({
    name: zod_1.z.string().trim().min(1).max(60).optional(),
    slug: zod_1.z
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
exports.InstructorProfileSchema = zod_1.z.object({
    bio: zod_1.z.string({ required_error: "Bio is required" }).trim().min(1).max(3000),
    photo: zod_1.z.string().trim().min(1).nullable().optional(),
    rank: zod_1.z.string().trim().min(1).max(120).nullable().optional(),
});
//# sourceMappingURL=Authoring.js.map