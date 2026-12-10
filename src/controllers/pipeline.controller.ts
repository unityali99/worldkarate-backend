import { Request, Response } from "express";
import { PipelineService } from "../services/pipeline.service";

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) {
    return null;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export class PipelineController {
  static async listPending(req: Request, res: Response) {
    let courseId: number | undefined;
    if (req.query.courseId !== undefined) {
      const parsed =
        typeof req.query.courseId === "string"
          ? parsePositiveInt(req.query.courseId)
          : null;
      if (parsed === null) {
        return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
      }
      courseId = parsed;
    }

    const result = await PipelineService.listPending(courseId);
    return res.status(200).json({ pending: result.pending });
  }

  static async claim(req: Request, res: Response) {
    const lessonId = parsePositiveInt(req.params.lessonId);
    if (lessonId === null) {
      return res.status(400).json({ message: "شناسه درس نامعتبر است" });
    }

    const result = await PipelineService.claimLesson(lessonId);
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.status(200).json({ lesson: result.lesson });
  }

  static async complete(req: Request, res: Response) {
    const lessonId = parsePositiveInt(req.params.lessonId);
    if (lessonId === null) {
      return res.status(400).json({ message: "شناسه درس نامعتبر است" });
    }

    const result = await PipelineService.completeLesson(lessonId, req.body);
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.status(200).json({ success: true });
  }

  static async fail(req: Request, res: Response) {
    const lessonId = parsePositiveInt(req.params.lessonId);
    if (lessonId === null) {
      return res.status(400).json({ message: "شناسه درس نامعتبر است" });
    }

    const result = await PipelineService.failLesson(
      lessonId,
      req.body.failureInfo,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.status(200).json({ success: true });
  }
}
