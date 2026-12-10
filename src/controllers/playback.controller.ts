import { Request, Response } from "express";
import { PlaybackService } from "../services/playback.service";

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) {
    return null;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function parseCourseAndLessonIds(
  req: Request,
): { courseId: number; lessonId: number } | null {
  const courseId = parsePositiveInt(req.params.id);
  const lessonId = parsePositiveInt(req.params.lessonId);
  if (courseId === null || lessonId === null) {
    return null;
  }
  return { courseId, lessonId };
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
    const ids = parseCourseAndLessonIds(req);
    if (!ids) {
      return res
        .status(400)
        .json({ message: "شناسه دوره یا درس نامعتبر است" });
    }

    const result = await PlaybackService.createPlaybackSession(
      ids.courseId,
      ids.lessonId,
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

  static async getManifest(req: Request, res: Response) {
    const ids = parseCourseAndLessonIds(req);
    if (!ids) {
      return res
        .status(400)
        .json({ message: "شناسه دوره یا درس نامعتبر است" });
    }

    const token = typeof req.query.t === "string" ? req.query.t : undefined;
    const result = await PlaybackService.getLessonManifest(
      ids.courseId,
      ids.lessonId,
      token,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/vnd.apple.mpegurl");
    return res.status(200).send(result.manifest);
  }

  static async getKey(req: Request, res: Response) {
    const ids = parseCourseAndLessonIds(req);
    if (!ids) {
      return res
        .status(400)
        .json({ message: "شناسه دوره یا درس نامعتبر است" });
    }

    const token = typeof req.query.t === "string" ? req.query.t : undefined;
    const result = await PlaybackService.getLessonKey(
      ids.courseId,
      ids.lessonId,
      token,
    );
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/octet-stream");
    return res.status(200).send(result.key);
  }

  static async updateProgress(req: Request, res: Response) {
    const ids = parseCourseAndLessonIds(req);
    if (!ids) {
      return res
        .status(400)
        .json({ message: "شناسه دوره یا درس نامعتبر است" });
    }

    const result = await PlaybackService.updateLessonProgress(
      ids.courseId,
      ids.lessonId,
      req.user!,
      req.body.positionSec,
    );
    if (result.status !== 204) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.status(204).end();
  }
}
