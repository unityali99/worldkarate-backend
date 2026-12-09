import crypto from "crypto";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { LessonProcessState, Role } from "@prisma/client";

vi.mock("../src/repositories/playback.repository", () => ({
  PlaybackRepository: {
    findCourseOutline: vi.fn(),
    findLessonForPlayback: vi.fn(),
    findLessonKeyForPlayback: vi.fn(),
  },
}));

vi.mock("../src/repositories/user.repository", () => ({
  UserRepository: {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    findUserCourseEnrollment: vi.fn(),
  },
}));

vi.mock("../utils/arvanStorage", async () => {
  const actual = await vi.importActual<typeof import("../utils/arvanStorage")>(
    "../utils/arvanStorage",
  );
  return {
    ...actual,
    getPrivateObjectText: vi.fn(),
  };
});

import courseRoutes from "../src/routes/course.routes";
import { errorHandler } from "../middleware/errorHandler";
import { PlaybackRepository } from "../src/repositories/playback.repository";
import { UserRepository } from "../src/repositories/user.repository";
import { getPrivateObjectText } from "../utils/arvanStorage";
import { signPlaybackTicket } from "../utils/playbackTicket";
import { wrapLessonKey } from "../utils/lessonKeyCrypto";

const ORIGINAL_BACKEND_URL = process.env.BACKEND_URL;

const publishedCourse = {
  id: 1,
  publishedAt: new Date("2026-11-01T00:00:00Z"),
  deletedAt: null,
  instructorId: 10,
};

function buildApp() {
  const app = express();
  app.use(cookieParser());
  app.use(courseRoutes);
  app.use(errorHandler);
  return app;
}

describe("M3 Manifest & Key Delivery Routes", () => {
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

  it("returns 400 for invalid :id or :lessonId on /manifest and /key", async () => {
    const app = buildApp();
    expect((await request(app).get("/course/abc/lesson/1/manifest")).status).toBe(400);
    expect((await request(app).get("/course/1/lesson/0/key")).status).toBe(400);
  });

  it("returns 403 for missing, forged, expired, or mismatched cid/lid tickets", async () => {
    const app = buildApp();
    const { token: otherLessonTicket } = signPlaybackTicket({
      cid: 1,
      lid: 999,
      prv: true,
    });
    const { token: expiredTicket } = signPlaybackTicket(
      { cid: 1, lid: 101, prv: true },
      -10,
    );

    expect(
      (await request(app).get("/course/1/lesson/101/manifest")).status,
    ).toBe(403);
    expect(
      (await request(app).get("/course/1/lesson/101/manifest?t=bad.jwt.sig"))
        .status,
    ).toBe(403);
    expect(
      (
        await request(app).get(
          `/course/1/lesson/101/manifest?t=${otherLessonTicket}`,
        )
      ).status,
    ).toBe(403);
    expect(
      (await request(app).get(`/course/1/lesson/101/key?t=${expiredTicket}`))
        .status,
    ).toBe(403);
    expect(
      (
        await request(app).get(
          `/course/1/lesson/101/key?t=${otherLessonTicket}`,
        )
      ).status,
    ).toBe(403);
  });

  it("serves rewritten manifest with no-store header and pre-signed segment URLs", async () => {
    process.env.BACKEND_URL = "https://api.worldkarate.ir/";
    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 101,
      isPreview: true,
      processState: LessonProcessState.READY,
      assetPrefix: "hls/1/101/a8f3c1d2",
      deletedAt: null,
      section: {
        deletedAt: null,
        courseId: 1,
        course: publishedCourse,
      },
    });
    (getPrivateObjectText as any).mockResolvedValue(
      [
        "#EXTM3U",
        "#EXT-X-VERSION:3",
        '#EXT-X-KEY:METHOD=AES-128,URI="__KEY_URI__"',
        "#EXTINF:4.000,",
        "seg_000.ts",
        "#EXT-X-ENDLIST",
      ].join("\n"),
    );

    const { token } = signPlaybackTicket({ cid: 1, lid: 101, prv: true });
    const res = await request(buildApp()).get(
      `/course/1/lesson/101/manifest?t=${encodeURIComponent(token)}`,
    );

    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["content-type"]).toContain(
      "application/vnd.apple.mpegurl",
    );
    expect(getPrivateObjectText).toHaveBeenCalledWith(
      "hls/1/101/a8f3c1d2/master.m3u8",
    );

    const lines = res.text.split("\n");
    expect(lines[2]).toBe(
      `#EXT-X-KEY:METHOD=AES-128,URI="https://api.worldkarate.ir/course/1/lesson/101/key?t=${encodeURIComponent(token)}"`,
    );
    expect(lines[4]).toMatch(
      /^https:\/\/s3\.ir-central1\.arvanstorage\.ir\/worldkarate\/hls\/1\/101\/a8f3c1d2\/seg_000\.ts\?X-Amz-Algorithm=AWS4-HMAC-SHA256.*X-Amz-Signature=/,
    );
  });

  it("returns 404 when master.m3u8 is missing in S3 or LessonKey is absent", async () => {
    const app = buildApp();
    const { token } = signPlaybackTicket({ cid: 1, lid: 101, prv: true });

    (PlaybackRepository.findLessonForPlayback as any).mockResolvedValue({
      id: 101,
      isPreview: true,
      processState: LessonProcessState.READY,
      assetPrefix: "hls/1/101/a8f3c1d2",
      deletedAt: null,
      section: { deletedAt: null, courseId: 1, course: publishedCourse },
    });
    (getPrivateObjectText as any).mockResolvedValue(null);

    expect(
      (
        await request(app).get(
          `/course/1/lesson/101/manifest?t=${encodeURIComponent(token)}`,
        )
      ).status,
    ).toBe(404);

    (PlaybackRepository.findLessonKeyForPlayback as any).mockResolvedValue({
      id: 101,
      isPreview: true,
      processState: LessonProcessState.READY,
      assetPrefix: "hls/1/101/a8f3c1d2",
      deletedAt: null,
      key: null,
      section: { deletedAt: null, courseId: 1, course: publishedCourse },
    });

    expect(
      (
        await request(app).get(
          `/course/1/lesson/101/key?t=${encodeURIComponent(token)}`,
        )
      ).status,
    ).toBe(404);
  });

  it("unwraps and serves the exact 16-byte AES key with no-store for enrolled user, and denies unenrolled", async () => {
    const app = buildApp();
    const rawKey = crypto.randomBytes(16);
    const wrapped = wrapLessonKey(rawKey);

    (PlaybackRepository.findLessonKeyForPlayback as any).mockResolvedValue({
      id: 102,
      isPreview: false,
      processState: LessonProcessState.READY,
      assetPrefix: "hls/1/102/deadbeef",
      deletedAt: null,
      key: wrapped,
      section: { deletedAt: null, courseId: 1, course: publishedCourse },
    });
    (UserRepository.findById as any).mockResolvedValue({
      id: 7,
      role: Role.USER,
    });
    (UserRepository.findUserCourseEnrollment as any).mockResolvedValue({
      userId: 7,
      courseId: 1,
    });

    const { token } = signPlaybackTicket({
      cid: 1,
      lid: 102,
      uid: 7,
      prv: false,
    });

    const okRes = await request(app)
      .get(`/course/1/lesson/102/key?t=${encodeURIComponent(token)}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () => cb(null, Buffer.concat(chunks)));
      });

    expect(okRes.status).toBe(200);
    expect(okRes.headers["cache-control"]).toBe("no-store");
    expect(okRes.headers["content-type"]).toContain("application/octet-stream");
    expect(Buffer.isBuffer(okRes.body)).toBe(true);
    expect((okRes.body as Buffer).equals(rawKey)).toBe(true);

    // If enrollment was revoked after ticket issuance, /key denies with 403
    (UserRepository.findUserCourseEnrollment as any).mockResolvedValue(null);
    const revokedRes = await request(app).get(
      `/course/1/lesson/102/key?t=${encodeURIComponent(token)}`,
    );
    expect(revokedRes.status).toBe(403);
  });
});
