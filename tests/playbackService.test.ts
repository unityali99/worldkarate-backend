import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";
import { LessonProcessState, Role } from "@prisma/client";

vi.mock("../src/repositories/playback.repository", () => ({
  PlaybackRepository: {
    findCourseOutline: vi.fn(),
    findLessonForPlayback: vi.fn(),
  },
}));

vi.mock("../src/repositories/user.repository", () => ({
  UserRepository: {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    findUserCourseEnrollment: vi.fn(),
  },
}));

import {
  canPlay,
  PlaybackService,
} from "../src/services/playback.service";
import { PlaybackRepository } from "../src/repositories/playback.repository";
import { UserRepository } from "../src/repositories/user.repository";
import courseRoutes from "../src/routes/course.routes";
import { errorHandler } from "../middleware/errorHandler";
import { verifyPlaybackTicket } from "../utils/playbackTicket";

const ORIGINAL_BACKEND_URL = process.env.BACKEND_URL;

const publishedCourse = {
  publishedAt: new Date("2026-11-01T00:00:00Z"),
  deletedAt: null,
  instructorId: 10,
};

const readyPaidLesson = {
  deletedAt: null,
  processState: LessonProcessState.READY,
  assetPrefix: "hls/1/102/abc12345",
  isPreview: false,
};

const readyPreviewLesson = {
  deletedAt: null,
  processState: LessonProcessState.READY,
  assetPrefix: "hls/1/101/abc12345",
  isPreview: true,
};

function buildApp() {
  const app = express();
  app.use(cookieParser());
  app.use(courseRoutes);
  app.use(errorHandler);
  return app;
}

describe("canPlay resolver", () => {
  it("denies with 404 when course, section, or lesson is soft-deleted", () => {
    expect(
      canPlay({
        course: { ...publishedCourse, deletedAt: new Date() },
        sectionDeletedAt: null,
        lesson: readyPreviewLesson,
        user: { id: 1, role: Role.ADMIN },
        isEnrolled: true,
      }).status,
    ).toBe(404);

    expect(
      canPlay({
        course: publishedCourse,
        sectionDeletedAt: new Date(),
        lesson: readyPreviewLesson,
        user: { id: 1, role: Role.ADMIN },
        isEnrolled: true,
      }).status,
    ).toBe(404);

    expect(
      canPlay({
        course: publishedCourse,
        sectionDeletedAt: null,
        lesson: { ...readyPreviewLesson, deletedAt: new Date() },
        user: { id: 1, role: Role.ADMIN },
        isEnrolled: true,
      }).status,
    ).toBe(404);
  });

  it("hides unpublished draft courses from guests/students/other instructors, but allows ADMIN and course INSTRUCTOR", () => {
    const draftCourse = { ...publishedCourse, publishedAt: null };

    expect(
      canPlay({
        course: draftCourse,
        sectionDeletedAt: null,
        lesson: readyPreviewLesson,
        user: null,
        isEnrolled: false,
      }).status,
    ).toBe(404);

    expect(
      canPlay({
        course: draftCourse,
        sectionDeletedAt: null,
        lesson: readyPaidLesson,
        user: { id: 99, role: Role.INSTRUCTOR },
        isEnrolled: false,
      }).status,
    ).toBe(404);

    expect(
      canPlay({
        course: draftCourse,
        sectionDeletedAt: null,
        lesson: readyPaidLesson,
        user: { id: 10, role: Role.INSTRUCTOR },
        isEnrolled: false,
      }),
    ).toEqual({ allowed: true });

    expect(
      canPlay({
        course: draftCourse,
        sectionDeletedAt: null,
        lesson: readyPaidLesson,
        user: { id: 1, role: Role.ADMIN },
        isEnrolled: false,
      }),
    ).toEqual({ allowed: true });
  });

  it("returns 404 when lesson is not READY or missing assetPrefix", () => {
    for (const state of [
      LessonProcessState.NONE,
      LessonProcessState.UPLOADED,
      LessonProcessState.PROCESSING,
      LessonProcessState.FAILED,
    ]) {
      expect(
        canPlay({
          course: publishedCourse,
          sectionDeletedAt: null,
          lesson: { ...readyPreviewLesson, processState: state },
          user: { id: 1, role: Role.ADMIN },
          isEnrolled: true,
        }).status,
      ).toBe(404);
    }

    expect(
      canPlay({
        course: publishedCourse,
        sectionDeletedAt: null,
        lesson: { ...readyPreviewLesson, assetPrefix: null },
        user: { id: 1, role: Role.ADMIN },
        isEnrolled: true,
      }).status,
    ).toBe(404);
  });

  it("allows preview for guests, and enforces enrollment for paid lessons", () => {
    expect(
      canPlay({
        course: publishedCourse,
        sectionDeletedAt: null,
        lesson: readyPreviewLesson,
        user: null,
        isEnrolled: false,
      }),
    ).toEqual({ allowed: true });

    expect(
      canPlay({
        course: publishedCourse,
        sectionDeletedAt: null,
        lesson: readyPaidLesson,
        user: null,
        isEnrolled: false,
      }).status,
    ).toBe(403);

    expect(
      canPlay({
        course: publishedCourse,
        sectionDeletedAt: null,
        lesson: readyPaidLesson,
        user: { id: 5, role: Role.USER },
        isEnrolled: false,
      }).status,
    ).toBe(403);

    expect(
      canPlay({
        course: publishedCourse,
        sectionDeletedAt: null,
        lesson: readyPaidLesson,
        user: { id: 5, role: Role.USER },
        isEnrolled: true,
      }),
    ).toEqual({ allowed: true });
  });
});

describe("PlaybackService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.BACKEND_URL;
  });

  afterEach(() => {
    if (ORIGINAL_BACKEND_URL === undefined) {
      delete process.env.BACKEND_URL;
    } else {
      process.env.BACKEND_URL = ORIGINAL_BACKEND_URL;
    }
  });

  it("getCourseOutline returns 404 for missing, deleted, or unpublished courses", async () => {
    (PlaybackRepository.findCourseOutline as any).mockResolvedValue(null);
    expect((await PlaybackService.getCourseOutline(1)).status).toBe(404);

    (PlaybackRepository.findCourseOutline as any).mockResolvedValue({
      id: 1,
      ...publishedCourse,
      publishedAt: null,
      sections: [],
    });
    expect(
      (await PlaybackService.getCourseOutline(1, { id: 5, role: Role.USER }))
        .status,
    ).toBe(404);
  });

  it("getCourseOutline hides non-READY lessons from guests/students and computes locked & progress", async () => {
    const completedAt = new Date("2026-12-01T10:00:00Z");
    (PlaybackRepository.findCourseOutline as any).mockResolvedValue({
      id: 1,
      ...publishedCourse,
      sections: [
        {
          id: 10,
          title: "Basics",
          description: null,
          coverImg: null,
          position: 1,
          lessons: [
            {
              id: 101,
              title: "Intro",
              description: null,
              coverImg: null,
              position: 1,
              durationSec: 300,
              isPreview: true,
              processState: LessonProcessState.READY,
              progress: [{ positionSec: 298, completedAt }],
            },
            {
              id: 102,
              title: "Paid Ready",
              description: null,
              coverImg: null,
              position: 2,
              durationSec: 600,
              isPreview: false,
              processState: LessonProcessState.READY,
              progress: [],
            },
            {
              id: 103,
              title: "Still Encoding",
              description: null,
              coverImg: null,
              position: 3,
              durationSec: 0,
              isPreview: false,
              processState: LessonProcessState.PROCESSING,
              progress: [],
            },
          ],
        },
      ],
    });
    (UserRepository.findUserCourseEnrollment as any).mockResolvedValue(null);

    const guestOutline = await PlaybackService.getCourseOutline(1);
    expect(guestOutline.status).toBe(200);
    if (guestOutline.status === 200) {
      expect(guestOutline.sections[0].lessons).toHaveLength(2);
      expect(guestOutline.sections[0].lessons[0]).toMatchObject({
        id: 101,
        locked: false,
        positionSec: 298,
        completedAt,
      });
      expect(guestOutline.sections[0].lessons[1]).toMatchObject({
        id: 102,
        locked: true,
        positionSec: 0,
        completedAt: null,
      });
    }
    expect(UserRepository.findUserCourseEnrollment).not.toHaveBeenCalled();

    // Unenrolled user sees paid lesson as locked
    const unenrolled = await PlaybackService.getCourseOutline(1, {
      id: 5,
      role: Role.USER,
    });
    expect(unenrolled.status).toBe(200);
    if (unenrolled.status === 200) {
      expect(unenrolled.sections[0].lessons[1].locked).toBe(true);
    }

    // Course instructor sees all lessons including PROCESSING, all unlocked
    const instructorOutline = await PlaybackService.getCourseOutline(1, {
      id: 10,
      role: Role.INSTRUCTOR,
    });
    expect(instructorOutline.status).toBe(200);
    if (instructorOutline.status === 200) {
      expect(instructorOutline.sections[0].lessons).toHaveLength(3);
      expect(
        instructorOutline.sections[0].lessons.every((l) => l.locked === false),
      ).toBe(true);
    }
  });

  it("createPlaybackSession rejects cross-course lessonId mismatch with 404", async () => {
    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 101,
      ...readyPreviewLesson,
      section: {
        deletedAt: null,
        courseId: 2,
        course: { id: 2, ...publishedCourse },
      },
    });

    const res = await PlaybackService.createPlaybackSession(1, 101);
    expect(res.status).toBe(404);
  });

  it("createPlaybackSession prefixes BACKEND_URL when set and strips trailing slashes", async () => {
    process.env.BACKEND_URL = "https://api.worldkarate.ir///";
    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 101,
      ...readyPreviewLesson,
      section: {
        deletedAt: null,
        courseId: 1,
        course: { id: 1, ...publishedCourse },
      },
    });

    const res = await PlaybackService.createPlaybackSession(1, 101);
    expect(res.status).toBe(200);
    if (res.status === 200) {
      expect(
        res.manifestUrl.startsWith(
          "https://api.worldkarate.ir/course/1/lesson/101/manifest?t=",
        ),
      ).toBe(true);
      const token = new URL(res.manifestUrl).searchParams.get("t")!;
      expect(verifyPlaybackTicket(token)).toMatchObject({
        cid: 1,
        lid: 101,
        prv: true,
      });
    }
  });
});

describe("M2 Playback HTTP Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.BACKEND_URL;
  });

  it("returns 400 on invalid :id or :lessonId params", async () => {
    const app = buildApp();

    const outlineBad = await request(app).get("/course/abc/outline");
    const playbackBad = await request(app).get("/course/1/lesson/0/playback");

    expect(outlineBad.status).toBe(400);
    expect(playbackBad.status).toBe(400);
  });

  it("GET /course/:id/outline works for guest and enrolled user", async () => {
    (PlaybackRepository.findCourseOutline as any).mockResolvedValue({
      id: 1,
      ...publishedCourse,
      sections: [
        {
          id: 10,
          title: "Module 1",
          description: "Desc",
          coverImg: null,
          position: 1,
          lessons: [
            {
              id: 102,
              title: "Paid Lesson",
              description: null,
              coverImg: null,
              position: 1,
              durationSec: 500,
              isPreview: false,
              processState: LessonProcessState.READY,
              progress: [{ positionSec: 120, completedAt: null }],
            },
          ],
        },
      ],
    });
    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 7,
      email: "student@example.com",
      role: Role.USER,
    });
    (UserRepository.findUserCourseEnrollment as any).mockResolvedValue({
      userId: 7,
      courseId: 1,
    });

    const token = jwt.sign(
      { email: "student@example.com" },
      process.env.JWT_SECRET!,
    );

    const res = await request(buildApp())
      .get("/course/1/outline")
      .set("Cookie", `auth-token=${token}`);

    expect(res.status).toBe(200);
    expect(res.body.sections[0].lessons[0]).toMatchObject({
      id: 102,
      locked: false,
      positionSec: 120,
    });
  });

  it("GET /course/:id/lesson/:lessonId/playback denies guest on paid lesson (403) and issues ticket for preview & enrolled", async () => {
    const app = buildApp();

    // 1) Guest on paid lesson -> 403
    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 102,
      ...readyPaidLesson,
      section: {
        deletedAt: null,
        courseId: 1,
        course: { id: 1, ...publishedCourse },
      },
    });
    const denied = await request(app).get("/course/1/lesson/102/playback");
    expect(denied.status).toBe(403);

    // 2) Guest on preview lesson -> 200
    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 101,
      ...readyPreviewLesson,
      section: {
        deletedAt: null,
        courseId: 1,
        course: { id: 1, ...publishedCourse },
      },
    });
    const previewRes = await request(app).get("/course/1/lesson/101/playback");
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.manifestUrl).toMatch(
      /^\/course\/1\/lesson\/101\/manifest\?t=/,
    );
    expect(previewRes.body.expiresAt).toBeTruthy();

    // 3) Enrolled user on paid lesson -> 200 with uid in ticket
    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 102,
      ...readyPaidLesson,
      section: {
        deletedAt: null,
        courseId: 1,
        course: { id: 1, ...publishedCourse },
      },
    });
    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 7,
      email: "student@example.com",
      role: Role.USER,
    });
    (UserRepository.findUserCourseEnrollment as any).mockResolvedValue({
      userId: 7,
      courseId: 1,
    });
    const authCookie = jwt.sign(
      { email: "student@example.com" },
      process.env.JWT_SECRET!,
    );

    const paidRes = await request(app)
      .get("/course/1/lesson/102/playback")
      .set("Cookie", `auth-token=${authCookie}`);

    expect(paidRes.status).toBe(200);
    const ticket = new URL(
      `http://localhost${paidRes.body.manifestUrl}`,
    ).searchParams.get("t")!;
    expect(verifyPlaybackTicket(ticket)).toMatchObject({
      cid: 1,
      lid: 102,
      uid: 7,
      prv: false,
    });
  });
});
