import crypto from "crypto";
import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { LessonProcessState } from "@prisma/client";

vi.mock("../src/repositories/pipeline.repository", () => ({
  PipelineRepository: {
    findPendingLessons: vi.fn(),
    findLessonMeta: vi.fn(),
    claimLesson: vi.fn(),
    completeLesson: vi.fn(),
    failLesson: vi.fn(),
  },
}));

vi.mock("../src/repositories/user.repository", () => ({
  UserRepository: {
    findByEmail: vi.fn(),
    findById: vi.fn(),
  },
}));

import pipelineRoutes from "../src/routes/pipeline.routes";
import { errorHandler } from "../middleware/errorHandler";
import { PipelineRepository } from "../src/repositories/pipeline.repository";
import { unwrapLessonKey } from "../utils/lessonKeyCrypto";

const WORKER_HEADER = `Bearer ${process.env.PIPELINE_WORKER_TOKEN!}`;

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(pipelineRoutes);
  app.use(errorHandler);
  return app;
}

describe("M5 Pipeline Routes & Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /pipeline/pending returns formatted pending lessons", async () => {
    const updatedAt = new Date("2026-12-10T10:00:00Z");
    (PipelineRepository.findPendingLessons as any).mockResolvedValue([
      {
        id: 102,
        masterKey: "masters/1/102.mp4",
        processState: LessonProcessState.UPLOADED,
        processingSince: null,
        updatedAt,
        section: { courseId: 1 },
      },
    ]);

    const res = await request(buildApp())
      .get("/pipeline/pending")
      .set("Authorization", WORKER_HEADER);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      pending: [
        {
          lessonId: 102,
          courseId: 1,
          masterKey: "masters/1/102.mp4",
          processState: "UPLOADED",
          processingSince: null,
          updatedAt: updatedAt.toISOString(),
        },
      ],
    });
  });

  it("GET /pipeline/pending supports optional ?courseId= filter and validates it", async () => {
    const app = buildApp();
    (PipelineRepository.findPendingLessons as any).mockResolvedValue([]);

    const filteredRes = await request(app)
      .get("/pipeline/pending?courseId=5")
      .set("Authorization", WORKER_HEADER);
    expect(filteredRes.status).toBe(200);
    expect(PipelineRepository.findPendingLessons).toHaveBeenCalledWith(
      expect.any(Date),
      5,
    );

    const badRes = await request(app)
      .get("/pipeline/pending?courseId=abc")
      .set("Authorization", WORKER_HEADER);
    expect(badRes.status).toBe(400);
  });

  it("POST /pipeline/claim/:lessonId handles 200, 400, 404, and 409", async () => {
    const app = buildApp();

    expect(
      (
        await request(app)
          .post("/pipeline/claim/abc")
          .set("Authorization", WORKER_HEADER)
      ).status,
    ).toBe(400);

    const claimedAt = new Date("2026-12-10T10:05:00Z");
    (PipelineRepository.claimLesson as any).mockResolvedValueOnce({
      id: 102,
      courseId: 1,
      masterKey: "masters/1/102.mp4",
      processState: LessonProcessState.PROCESSING,
      processingSince: claimedAt,
    });
    const okRes = await request(app)
      .post("/pipeline/claim/102")
      .set("Authorization", WORKER_HEADER);
    expect(okRes.status).toBe(200);
    expect(okRes.body.lesson).toMatchObject({
      id: 102,
      courseId: 1,
      masterKey: "masters/1/102.mp4",
      processState: "PROCESSING",
    });

    // Missing or soft-deleted lesson -> 404
    (PipelineRepository.claimLesson as any).mockResolvedValueOnce(null);
    (PipelineRepository.findLessonMeta as any).mockResolvedValueOnce(null);
    expect(
      (
        await request(app)
          .post("/pipeline/claim/999")
          .set("Authorization", WORKER_HEADER)
      ).status,
    ).toBe(404);

    // Already claimed within timeout -> 409
    (PipelineRepository.claimLesson as any).mockResolvedValueOnce(null);
    (PipelineRepository.findLessonMeta as any).mockResolvedValueOnce({
      id: 102,
      masterKey: "masters/1/102.mp4",
      processState: LessonProcessState.PROCESSING,
      processingSince: claimedAt,
      deletedAt: null,
      section: {
        deletedAt: null,
        courseId: 1,
        course: { deletedAt: null },
      },
    });
    expect(
      (
        await request(app)
          .post("/pipeline/claim/102")
          .set("Authorization", WORKER_HEADER)
      ).status,
    ).toBe(409);
  });

  it("POST /pipeline/complete/:lessonId wraps the 16-byte key, normalizes assetPrefix, and sets READY", async () => {
    const rawKey = crypto.randomBytes(16);
    (PipelineRepository.completeLesson as any).mockResolvedValue(true);

    const res = await request(buildApp())
      .post("/pipeline/complete/102")
      .set("Authorization", WORKER_HEADER)
      .send({
        durationSec: 420,
        assetPrefix: "/hls/1/102/a8f3c1d2/",
        rawKeyBase64: rawKey.toString("base64"),
      });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });

    const [, payload] = (PipelineRepository.completeLesson as any).mock.calls[0];
    expect(payload.durationSec).toBe(420);
    expect(payload.assetPrefix).toBe("hls/1/102/a8f3c1d2");
    expect(payload.algorithm).toBe("aes-256-gcm");
    expect(unwrapLessonKey(payload).equals(rawKey)).toBe(true);
  });

  it("POST /pipeline/complete/:lessonId rejects bad keys, unsafe prefixes, and state conflicts", async () => {
    const app = buildApp();

    // Bad key length (15 bytes) -> 400
    expect(
      (
        await request(app)
          .post("/pipeline/complete/102")
          .set("Authorization", WORKER_HEADER)
          .send({
            durationSec: 100,
            assetPrefix: "hls/1/102/abc",
            rawKeyBase64: Buffer.alloc(15).toString("base64"),
          })
      ).status,
    ).toBe(400);

    // Path traversal assetPrefix -> 400
    expect(
      (
        await request(app)
          .post("/pipeline/complete/102")
          .set("Authorization", WORKER_HEADER)
          .send({
            durationSec: 100,
            assetPrefix: "hls/../secret",
            rawKeyBase64: Buffer.alloc(16).toString("base64"),
          })
      ).status,
    ).toBe(400);

    // Not in PROCESSING state -> 409
    (PipelineRepository.completeLesson as any).mockResolvedValue(false);
    (PipelineRepository.findLessonMeta as any).mockResolvedValue({
      id: 102,
      masterKey: "masters/1/102.mp4",
      processState: LessonProcessState.UPLOADED,
      processingSince: null,
      deletedAt: null,
      section: { deletedAt: null, courseId: 1, course: { deletedAt: null } },
    });
    expect(
      (
        await request(app)
          .post("/pipeline/complete/102")
          .set("Authorization", WORKER_HEADER)
          .send({
            durationSec: 100,
            assetPrefix: "hls/1/102/abc",
            rawKeyBase64: Buffer.alloc(16).toString("base64"),
          })
      ).status,
    ).toBe(409);
  });

  it("POST /pipeline/fail/:lessonId records failureInfo and handles 400, 404, 409", async () => {
    const app = buildApp();

    expect(
      (
        await request(app)
          .post("/pipeline/fail/102")
          .set("Authorization", WORKER_HEADER)
          .send({ failureInfo: "   " })
      ).status,
    ).toBe(400);

    (PipelineRepository.failLesson as any).mockResolvedValueOnce(true);
    const ok = await request(app)
      .post("/pipeline/fail/102")
      .set("Authorization", WORKER_HEADER)
      .send({ failureInfo: "ffprobe error" });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ success: true });
    expect(PipelineRepository.failLesson).toHaveBeenCalledWith(
      102,
      "ffprobe error",
    );

    (PipelineRepository.failLesson as any).mockResolvedValueOnce(false);
    (PipelineRepository.findLessonMeta as any).mockResolvedValueOnce(null);
    expect(
      (
        await request(app)
          .post("/pipeline/fail/999")
          .set("Authorization", WORKER_HEADER)
          .send({ failureInfo: "err" })
      ).status,
    ).toBe(404);

    (PipelineRepository.failLesson as any).mockResolvedValueOnce(false);
    (PipelineRepository.findLessonMeta as any).mockResolvedValueOnce({
      id: 102,
      masterKey: "masters/1/102.mp4",
      processState: LessonProcessState.READY,
      processingSince: null,
      deletedAt: null,
      section: { deletedAt: null, courseId: 1, course: { deletedAt: null } },
    });
    expect(
      (
        await request(app)
          .post("/pipeline/fail/102")
          .set("Authorization", WORKER_HEADER)
          .send({ failureInfo: "err" })
      ).status,
    ).toBe(409);
  });
});
