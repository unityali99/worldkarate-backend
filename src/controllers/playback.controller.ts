import { Request, Response } from "express";
import { PlaybackService } from "../services/playback.service";

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) {
    return null;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export class PlaybackController {
  static async getOutline(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    if (courseId === null) {
      return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
    }

    const result = await PlaybackService.getCourseOutline(courseId, req.user);
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.status(200).json({ sections: result.sections });
  }

  static async getPlayback(req: Request, res: Response) {
    const courseId = parsePositiveInt(req.params.id);
    const lessonId = parsePositiveInt(req.params.lessonId);
    if (courseId === null || lessonId === null) {
      return res
        .status(400)
        .json({ message: "شناسه دوره یا درس نامعتبر است" });
    }

    const result = await PlaybackService.createPlaybackSession(
      courseId,
      lessonId,
      req.user,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.status(200).json({
      manifestUrl: result.manifestUrl,
      expiresAt: result.expiresAt,
    });
  }
}
