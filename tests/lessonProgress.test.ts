import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";
import { LessonProcessState, Role } from "@prisma/client";

vi.mock("../src/repositories/playback.repository", () => ({
  PlaybackRepository: {
    findCourseOutline: vi.fn(),
    findLessonForPlayback: vi.fn(),
    findLessonKeyForPlayback: vi.fn(),
    upsertLessonProgress: vi.fn(),
  },
}));

vi.mock("../src/repositories/user.repository", () => ({
  UserRepository: {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    findUserCourseEnrollment: vi.fn(),
  },
}));

import courseRoutes from "../src/routes/course.routes";
import { errorHandler } from "../middleware/errorHandler";
import { PlaybackRepository } from "../src/repositories/playback.repository";
import { UserRepository } from "../src/repositories/user.repository";
import {
  COMPLETION_THRESHOLD_SEC,
  evaluateLessonProgress,
} from "../src/services/playback.service";

const publishedCourse = {
  id: 1,
  publishedAt: new Date("2026-11-01T00:00:00Z"),
  deletedAt: null,
  instructorId: 10,
};

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(courseRoutes);
  app.use(errorHandler);
  return app;
}

function authCookieFor(email = "student@example.com") {
  return `auth-token=${jwt.sign({ email }, process.env.JWT_SECRET!)}`;
}

describe("evaluateLessonProgress", () => {
  it("floors fractional seconds and checks durationSec - 5 threshold", () => {
    expect(COMPLETION_THRESHOLD_SEC).toBe(5);
    expect(evaluateLessonProgress(42.9, 300)).toEqual({
      positionSec: 42,
      completed: false,
    });
    expect(evaluateLessonProgress(294.9, 300)).toEqual({
      positionSec: 294,
      completed: false,
    });
    expect(evaluateLessonProgress(295, 300)).toEqual({
      positionSec: 295,
      completed: true,
    });
  });

  it("clamps positionSec to durationSec when durationSec > 0", () => {
    expect(evaluateLessonProgress(450, 300)).toEqual({
      positionSec: 300,
      completed: true,
    });
  });

  it("never marks completed when durationSec is 0, and handles short <= 5s lessons", () => {
    expect(evaluateLessonProgress(120, 0)).toEqual({
      positionSec: 120,
      completed: false,
    });
    expect(evaluateLessonProgress(1, 4)).toEqual({
      positionSec: 1,
      completed: true,
    });
  });
});

describe("PUT /course/:id/lesson/:lessonId/progress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 7,
      email: "student@example.com",
      role: Role.USER,
    });
    (PlaybackRepository.upsertLessonProgress as any).mockResolvedValue({});
  });

  it("returns 403 for unauthenticated guests", async () => {
    const res = await request(buildApp())
      .put("/course/1/lesson/102/progress")
      .send({ positionSec: 50 });

    expect(res.status).toBe(403);
    expect(PlaybackRepository.upsertLessonProgress).not.toHaveBeenCalled();
  });

  it("returns 400 on invalid route params or invalid request body", async () => {
    const app = buildApp();
    const cookie = authCookieFor();

    expect(
      (
        await request(app)
          .put("/course/abc/lesson/102/progress")
          .set("Cookie", cookie)
          .send({ positionSec: 10 })
      ).status,
    ).toBe(400);

    expect(
      (
        await request(app)
          .put("/course/1/lesson/0/progress")
          .set("Cookie", cookie)
          .send({ positionSec: 10 })
      ).status,
    ).toBe(400);

    for (const badBody of [{ positionSec: -1 }, {}, { positionSec: "10" }]) {
      const res = await request(app)
        .put("/course/1/lesson/102/progress")
        .set("Cookie", cookie)
        .send(badBody);
      expect(res.status).toBe(400);
    }
    expect(PlaybackRepository.upsertLessonProgress).not.toHaveBeenCalled();
  });

  it("returns 403 for an unenrolled user on a paid lesson", async () => {
    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 102,
      durationSec: 300,
      isPreview: false,
      processState: LessonProcessState.READY,
      assetPrefix: "hls/1/102/abc",
      deletedAt: null,
      section: { deletedAt: null, courseId: 1, course: publishedCourse },
    });
    (UserRepository.findUserCourseEnrollment as any).mockResolvedValue(null);

    const res = await request(buildApp())
      .put("/course/1/lesson/102/progress")
      .set("Cookie", authCookieFor())
      .send({ positionSec: 50 });

    expect(res.status).toBe(403);
    expect(PlaybackRepository.upsertLessonProgress).not.toHaveBeenCalled();
  });

  it("returns 404 for draft course, non-READY lesson, or cross-course mismatch", async () => {
    const app = buildApp();
    const cookie = authCookieFor();

    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 102,
      durationSec: 300,
      isPreview: true,
      processState: LessonProcessState.READY,
      assetPrefix: "hls/1/102/abc",
      deletedAt: null,
      section: {
        deletedAt: null,
        courseId: 2,
        course: { ...publishedCourse, id: 2 },
      },
    });
    expect(
      (
        await request(app)
          .put("/course/1/lesson/102/progress")
          .set("Cookie", cookie)
          .send({ positionSec: 10 })
      ).status,
    ).toBe(404);

    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 102,
      durationSec: 300,
      isPreview: true,
      processState: LessonProcessState.READY,
      assetPrefix: "hls/1/102/abc",
      deletedAt: null,
      section: {
        deletedAt: null,
        courseId: 1,
        course: { ...publishedCourse, publishedAt: null },
      },
    });
    expect(
      (
        await request(app)
          .put("/course/1/lesson/102/progress")
          .set("Cookie", cookie)
          .send({ positionSec: 10 })
      ).status,
    ).toBe(404);

    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 102,
      durationSec: 300,
      isPreview: true,
      processState: LessonProcessState.PROCESSING,
      assetPrefix: null,
      deletedAt: null,
      section: { deletedAt: null, courseId: 1, course: publishedCourse },
    });
    expect(
      (
        await request(app)
          .put("/course/1/lesson/102/progress")
          .set("Cookie", cookie)
          .send({ positionSec: 10 })
      ).status,
    ).toBe(404);
  });

  it("saves mid-lesson progress with completedAt undefined and marks completed at durationSec - 5", async () => {
    const app = buildApp();
    const cookie = authCookieFor();

    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 102,
      durationSec: 300,
      isPreview: false,
      processState: LessonProcessState.READY,
      assetPrefix: "hls/1/102/abc",
      deletedAt: null,
      section: { deletedAt: null, courseId: 1, course: publishedCourse },
    });
    (UserRepository.findUserCourseEnrollment as any).mockResolvedValue({
      userId: 7,
      courseId: 1,
    });

    const midRes = await request(app)
      .put("/course/1/lesson/102/progress")
      .set("Cookie", cookie)
      .send({ positionSec: 120.7 });

    expect(midRes.status).toBe(204);
    expect(PlaybackRepository.upsertLessonProgress).toHaveBeenLastCalledWith(
      7,
      102,
      120,
      undefined,
    );

    const endRes = await request(app)
      .put("/course/1/lesson/102/progress")
      .set("Cookie", cookie)
      .send({ positionSec: 295 });

    expect(endRes.status).toBe(204);
    expect(PlaybackRepository.upsertLessonProgress).toHaveBeenLastCalledWith(
      7,
      102,
      295,
      expect.any(Date),
    );
  });

  it("allows an authenticated non-enrolled user to save progress on an isPreview lesson", async () => {
    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 101,
      durationSec: 200,
      isPreview: true,
      processState: LessonProcessState.READY,
      assetPrefix: "hls/1/101/abc",
      deletedAt: null,
      section: { deletedAt: null, courseId: 1, course: publishedCourse },
    });

    const res = await request(buildApp())
      .put("/course/1/lesson/101/progress")
      .set("Cookie", authCookieFor())
      .send({ positionSec: 45 });

    expect(res.status).toBe(204);
    expect(UserRepository.findUserCourseEnrollment).not.toHaveBeenCalled();
    expect(PlaybackRepository.upsertLessonProgress).toHaveBeenCalledWith(
      7,
      101,
      45,
      undefined,
    );
  });
});
