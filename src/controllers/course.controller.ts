import { Request, Response } from "express";
import { CourseService } from "../services/course.service";

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) {
    return null;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export class CourseController {
  static async getAll(req: Request, res: Response) {
    const styleSlug =
      typeof req.query.style === "string" && req.query.style.trim()
        ? req.query.style.trim()
        : undefined;
    const courses = await CourseService.getAllCourses(styleSlug);
    return res.status(200).json(courses);
  }

  static async getById(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.courseId);
    if (courseId === null) {
      return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
    }

    const result = await CourseService.getCourseById(courseId, req.user);
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json(result.course);
  }

  static async getManageable(req: Request, res: Response) {
    const courses = await CourseService.getManageableCourses(req.user!);
    return res.status(200).json({ courses });
  }

  static async create(req: Request, res: Response) {
    const result = await CourseService.createCourse(req.body, req.user);
    return res.status(200).json(result);
  }

  static async update(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    if (courseId === null) {
      return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
    }

    const result = await CourseService.updateCourse(
      courseId,
      req.body,
      req.user!,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({ course: result.course });
  }

  static async publish(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    if (courseId === null) {
      return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
    }

    const result = await CourseService.setCoursePublished(
      courseId,
      req.body.published,
      req.user!,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({ course: result.course });
  }

  static async delete(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.courseId);
    if (courseId === null) {
      return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
    }

    const result = await CourseService.deleteCourse(courseId, req.user);
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json(result);
  }

  static async getUserCourses(req: Request, res: Response) {
    const user = req.user || req.body.user;
    const courses = await CourseService.getUserCourses(user.id);
    return res.status(200).json(courses);
  }

  static async getAdminCoursesByEmail(req: Request, res: Response) {
    const email = req.params.email;
    const result = await CourseService.getAdminCoursesByEmail(email);
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json(result.courses);
  }
}
