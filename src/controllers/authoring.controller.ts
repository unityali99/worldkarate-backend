import { Request, Response } from "express";
import { AuthoringService } from "../services/authoring.service";

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) {
    return null;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export class AuthoringController {
  static async createSection(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    if (courseId === null) {
      return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
    }

    const result = await AuthoringService.createSection(
      courseId,
      req.body,
      req.user!,
    );
    if (result.status !== 201) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(201).json({ section: result.section });
  }

  static async updateSection(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    const sectionId = parsePositiveInt(req.params.sectionId);
    if (courseId === null || sectionId === null) {
      return res.status(400).json({ message: "شناسه نامعتبر است" });
    }

    const result = await AuthoringService.updateSection(
      courseId,
      sectionId,
      req.body,
      req.user!,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({ section: result.section });
  }

  static async deleteSection(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    const sectionId = parsePositiveInt(req.params.sectionId);
    if (courseId === null || sectionId === null) {
      return res.status(400).json({ message: "شناسه نامعتبر است" });
    }

    const result = await AuthoringService.deleteSection(
      courseId,
      sectionId,
      req.user!,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({ success: true });
  }

  static async createLesson(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    const sectionId = parsePositiveInt(req.params.sectionId);
    if (courseId === null || sectionId === null) {
      return res.status(400).json({ message: "شناسه نامعتبر است" });
    }

    const result = await AuthoringService.createLesson(
      courseId,
      sectionId,
      req.body,
      req.user!,
    );
    if (result.status !== 201) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(201).json({ lesson: result.lesson });
  }

  static async updateLesson(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    const lessonId = parsePositiveInt(req.params.lessonId);
    if (courseId === null || lessonId === null) {
      return res.status(400).json({ message: "شناسه نامعتبر است" });
    }

    const result = await AuthoringService.updateLesson(
      courseId,
      lessonId,
      req.body,
      req.user!,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({ lesson: result.lesson });
  }

  static async deleteLesson(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    const lessonId = parsePositiveInt(req.params.lessonId);
    if (courseId === null || lessonId === null) {
      return res.status(400).json({ message: "شناسه نامعتبر است" });
    }

    const result = await AuthoringService.deleteLesson(
      courseId,
      lessonId,
      req.user!,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({ success: true });
  }

  static async createLessonUploadUrl(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    const lessonId = parsePositiveInt(req.params.lessonId);
    if (courseId === null || lessonId === null) {
      return res.status(400).json({ message: "شناسه نامعتبر است" });
    }

    const result = await AuthoringService.createLessonUploadUrl(
      courseId,
      lessonId,
      req.body,
      req.user!,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({
      uploadUrl: result.uploadUrl,
      masterKey: result.masterKey,
      expiresInSec: result.expiresInSec,
    });
  }

  static async createPublicMediaUploadUrl(req: Request, res: Response) {
    const result = await AuthoringService.createPublicMediaUploadUrl(
      req.body,
      req.user!,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({
      uploadUrl: result.uploadUrl,
      publicUrl: result.publicUrl,
      objectKey: result.objectKey,
      expiresInSec: result.expiresInSec,
    });
  }

  static async markLessonUploaded(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    const lessonId = parsePositiveInt(req.params.lessonId);
    if (courseId === null || lessonId === null) {
      return res.status(400).json({ message: "شناسه نامعتبر است" });
    }

    const result = await AuthoringService.markLessonUploaded(
      courseId,
      lessonId,
      req.user!,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({ lesson: result.lesson });
  }

  static async replaceBlocks(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    if (courseId === null) {
      return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
    }

    const result = await AuthoringService.replaceContentBlocks(
      courseId,
      req.body,
      req.user!,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({ blocks: result.blocks });
  }

  static async listStyles(_req: Request, res: Response) {
    const styles = await AuthoringService.listStyles();
    return res.status(200).json(styles);
  }

  static async createStyle(req: Request, res: Response) {
    const result = await AuthoringService.createStyle(req.body);
    if (result.status !== 201) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(201).json({ style: result.style });
  }

  static async updateStyle(req: Request, res: Response) {
    const styleId = parsePositiveInt(req.params.styleId);
    if (styleId === null) {
      return res.status(400).json({ message: "شناسه سبک نامعتبر است" });
    }

    const result = await AuthoringService.updateStyle(styleId, req.body);
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({ style: result.style });
  }

  static async deleteStyle(req: Request, res: Response) {
    const styleId = parsePositiveInt(req.params.styleId);
    if (styleId === null) {
      return res.status(400).json({ message: "شناسه سبک نامعتبر است" });
    }

    const result = await AuthoringService.deleteStyle(styleId);
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({ success: true });
  }

  static async getInstructorProfile(req: Request, res: Response) {
    const userId = parsePositiveInt(req.params.id);
    if (userId === null) {
      return res.status(400).json({ message: "شناسه مدرس نامعتبر است" });
    }

    const result = await AuthoringService.getInstructorProfile(userId);
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json({ profile: result.profile });
  }

  static async upsertInstructorProfile(req: Request, res: Response) {
    const result = await AuthoringService.upsertInstructorProfile(
      req.user!.id,
      req.body,
    );
    return res.status(200).json({ profile: result.profile });
  }
}
