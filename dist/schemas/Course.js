"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CoursePublishSchema = exports.CourseUpdateSchema = void 0;
const zod_1 = require("zod");
const Course = zod_1.z.object({
    title: zod_1.z
        .string({ required_error: "Title is required" })
        .min(5, "Title should not be less than 5 characters")
        .max(50, "Title should not be more than 50 characters"),
    description: zod_1.z
        .string({ required_error: "Description is required" })
        .min(20, "Description should not be less than 20 characters")
        .max(1000, "Description should not be more than 1000 characters"),
    price: zod_1.z
        .number({ required_error: "Price is required" })
        .int("Price must be an integer")
        .nonnegative("Price can't be negative"),
    img: zod_1.z.string({ required_error: "Course image is required" }).min(1),
    link: zod_1.z.string().optional(),
    previewLinks: zod_1.z.array(zod_1.z.string()).optional(),
    isForAnyStyle: zod_1.z.boolean().optional(),
    styleIds: zod_1.z.array(zod_1.z.number().int().positive()).optional(),
    instructorId: zod_1.z.number().int().positive().optional(),
});
exports.CourseUpdateSchema = zod_1.z
    .object({
    title: zod_1.z.string().min(5).max(50).optional(),
    description: zod_1.z.string().min(20).max(1000).optional(),
    price: zod_1.z.number().int().nonnegative().optional(),
    img: zod_1.z.string().min(1).optional(),
    link: zod_1.z.string().nullable().optional(),
    previewLinks: zod_1.z.array(zod_1.z.string()).optional(),
    isForAnyStyle: zod_1.z.boolean().optional(),
    styleIds: zod_1.z.array(zod_1.z.number().int().positive()).optional(),
    instructorId: zod_1.z.number().int().positive().nullable().optional(),
})
    .refine((data) => Object.keys(data).length > 0, {
    message: "حداقل یک فیلد برای ویرایش لازم است",
});
exports.CoursePublishSchema = zod_1.z.object({
    published: zod_1.z.boolean({ required_error: "published is required" }),
});
exports.default = Course;
//# sourceMappingURL=Course.js.map