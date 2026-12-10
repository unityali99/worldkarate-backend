import { Request, Response } from "express";
import { PipelineService } from "../services/pipeline.service";

function parseLessonId(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) {
    return null;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export class PipelineController {
  static async listPending(_req: Request, res: Response) {
    const result = await PipelineService.listPending();
    return res.status(200).json({ pending: result.pending });
  }

  static async claim(req: Request, res: Response) {
    const lessonId = parseLessonId(req.params.lessonId);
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
    const lessonId = parseLessonId(req.params.lessonId);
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
    const lessonId = parseLessonId(req.params.lessonId);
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
