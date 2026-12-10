import { z } from "zod";

const Course = z.object({
  title: z
    .string({ required_error: "Title is required" })
    .min(5, "Title should not be less than 5 characters")
    .max(50, "Title should not be more than 50 characters"),
  description: z
    .string({ required_error: "Description is required" })
    .min(20, "Description should not be less than 20 characters")
    .max(1000, "Description should not be more than 1000 characters"),
  price: z
    .number({ required_error: "Price is required" })
    .int("Price must be an integer")
    .nonnegative("Price can't be negative"),
  img: z.string({ required_error: "Course image is required" }).min(1),
  link: z.string().optional(),
  previewLinks: z.array(z.string()).optional(),
  isForAnyStyle: z.boolean().optional(),
  styleIds: z.array(z.number().int().positive()).optional(),
  instructorId: z.number().int().positive().optional(),
});

export const CourseUpdateSchema = z
  .object({
    title: z.string().min(5).max(50).optional(),
    description: z.string().min(20).max(1000).optional(),
    price: z.number().int().nonnegative().optional(),
    img: z.string().min(1).optional(),
    link: z.string().nullable().optional(),
    previewLinks: z.array(z.string()).optional(),
    isForAnyStyle: z.boolean().optional(),
    styleIds: z.array(z.number().int().positive()).optional(),
    instructorId: z.number().int().positive().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "حداقل یک فیلد برای ویرایش لازم است",
  });

export const CoursePublishSchema = z.object({
  published: z.boolean({ required_error: "published is required" }),
});

export type CourseType = z.infer<typeof Course>;
export type CourseUpdateInput = z.infer<typeof CourseUpdateSchema>;
export type CoursePublishInput = z.infer<typeof CoursePublishSchema>;

export default Course;
