import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";
import { BlockType, LessonProcessState, Role } from "@prisma/client";

vi.mock("../src/repositories/authoring.repository", () => ({
  AuthoringRepository: {
    findCourseOwnership: vi.fn(),
    createSection: vi.fn(),
    findSectionInCourse: vi.fn(),
    updateSection: vi.fn(),
    softDeleteSection: vi.fn(),
    createLesson: vi.fn(),
    findLessonInCourse: vi.fn(),
    updateLesson: vi.fn(),
    softDeleteLesson: vi.fn(),
    replaceContentBlocks: vi.fn(),
    findAllStyles: vi.fn(),
    findStyleById: vi.fn(),
    createStyle: vi.fn(),
    updateStyle: vi.fn(),
    deleteStyle: vi.fn(),
    findInstructorProfile: vi.fn(),
    upsertInstructorProfile: vi.fn(),
  },
}));

vi.mock("../src/repositories/user.repository", () => ({
  UserRepository: {
    findByEmail: vi.fn(),
    findById: vi.fn(),
  },
}));

import authoringRoutes from "../src/routes/authoring.routes";
import { errorHandler } from "../middleware/errorHandler";
import { AuthoringRepository } from "../src/repositories/authoring.repository";
import { UserRepository } from "../src/repositories/user.repository";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(authoringRoutes);
  app.use(errorHandler);
  return app;
}

function mockAuthUser(id: number, role: Role, email = "user@example.com") {
  const user = { id, email, role };
  (UserRepository.findByEmail as any).mockResolvedValue(user);
  (UserRepository.findById as any).mockResolvedValue(user);
  return `auth-token=${jwt.sign({ email }, process.env.JWT_SECRET!)}`;
}

describe("Authoring Routes (Sections, Lessons, Upload Handoff, Blocks, Styles, Profile)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("manages sections CRUD with ownership checks", async () => {
    const app = buildApp();
    const ownerCookie = mockAuthUser(10, Role.INSTRUCTOR, "owner@example.com");

    (AuthoringRepository.findCourseOwnership as any).mockResolvedValue({
      id: 1,
      instructorId: 10,
      deletedAt: null,
    });
    (AuthoringRepository.createSection as any).mockResolvedValue({
      id: 20,
      courseId: 1,
      title: "Foundations",
      position: 1,
    });

    const createRes = await request(app)
      .post("/course/1/sections")
      .set("Cookie", ownerCookie)
      .send({ title: "Foundations", position: 1 });
    expect(createRes.status).toBe(201);
    expect(createRes.body.section.id).toBe(20);

    // Cross-course section -> 404
    (AuthoringRepository.findSectionInCourse as any).mockResolvedValueOnce({
      id: 20,
      courseId: 99,
      deletedAt: null,
    });
    expect(
      (
        await request(app)
          .patch("/course/1/sections/20")
          .set("Cookie", ownerCookie)
          .send({ title: "Updated" })
      ).status,
    ).toBe(404);

    // Valid delete -> soft delete
    (AuthoringRepository.findSectionInCourse as any).mockResolvedValueOnce({
      id: 20,
      courseId: 1,
      deletedAt: null,
    });
    (AuthoringRepository.softDeleteSection as any).mockResolvedValue({});
    const delRes = await request(app)
      .delete("/course/1/sections/20")
      .set("Cookie", ownerCookie);
    expect(delRes.status).toBe(200);
    expect(AuthoringRepository.softDeleteSection).toHaveBeenCalledWith(20);
  });

  it("manages lessons CRUD, pre-signed upload-url, and upload-complete handoff to M5", async () => {
    const app = buildApp();
    const ownerCookie = mockAuthUser(10, Role.INSTRUCTOR, "owner@example.com");

    (AuthoringRepository.findCourseOwnership as any).mockResolvedValue({
      id: 1,
      instructorId: 10,
      deletedAt: null,
    });
    (AuthoringRepository.findSectionInCourse as any).mockResolvedValue({
      id: 20,
      courseId: 1,
      deletedAt: null,
    });
    (AuthoringRepository.createLesson as any).mockResolvedValue({
      id: 101,
      sectionId: 20,
      title: "Zenkutsu Dachi",
      position: 1,
    });

    const createRes = await request(app)
      .post("/course/1/sections/20/lessons")
      .set("Cookie", ownerCookie)
      .send({ title: "Zenkutsu Dachi", position: 1, isPreview: true });
    expect(createRes.status).toBe(201);

    // upload-url sets masterKey and returns SigV4 PUT URL
    (AuthoringRepository.findLessonInCourse as any).mockResolvedValueOnce({
      id: 101,
      masterKey: null,
      processState: LessonProcessState.NONE,
      deletedAt: null,
      section: { courseId: 1, deletedAt: null },
    });
    (AuthoringRepository.updateLesson as any).mockResolvedValue({});

    const urlRes = await request(app)
      .post("/course/1/lessons/101/upload-url")
      .set("Cookie", ownerCookie)
      .send({ contentType: "video/mp4", fileSizeBytes: 5000000 });
    expect(urlRes.status).toBe(200);
    expect(urlRes.body.masterKey).toBe("masters/1/101.mp4");
    expect(urlRes.body.uploadUrl).toContain(
      "https://s3.ir-central1.arvanstorage.ir/worldkarate/masters/1/101.mp4?",
    );
    expect(urlRes.body.uploadUrl).toContain("X-Amz-SignedHeaders=content-type%3Bhost");
    expect(AuthoringRepository.updateLesson).toHaveBeenCalledWith(101, {
      masterKey: "masters/1/101.mp4",
    });

    // upload-complete rejects 400 when masterKey missing
    (AuthoringRepository.findLessonInCourse as any).mockResolvedValueOnce({
      id: 101,
      masterKey: null,
      processState: LessonProcessState.NONE,
      deletedAt: null,
      section: { courseId: 1, deletedAt: null },
    });
    expect(
      (
        await request(app)
          .post("/course/1/lessons/101/upload-complete")
          .set("Cookie", ownerCookie)
      ).status,
    ).toBe(400);

    // upload-complete rejects 409 when PROCESSING
    (AuthoringRepository.findLessonInCourse as any).mockResolvedValueOnce({
      id: 101,
      masterKey: "masters/1/101.mp4",
      processState: LessonProcessState.PROCESSING,
      deletedAt: null,
      section: { courseId: 1, deletedAt: null },
    });
    expect(
      (
        await request(app)
          .post("/course/1/lessons/101/upload-complete")
          .set("Cookie", ownerCookie)
      ).status,
    ).toBe(409);

    // upload-complete transitions to UPLOADED
    (AuthoringRepository.findLessonInCourse as any).mockResolvedValueOnce({
      id: 101,
      masterKey: "masters/1/101.mp4",
      processState: LessonProcessState.NONE,
      deletedAt: null,
      section: { courseId: 1, deletedAt: null },
    });
    (AuthoringRepository.updateLesson as any).mockResolvedValueOnce({
      id: 101,
      processState: LessonProcessState.UPLOADED,
    });
    const completeRes = await request(app)
      .post("/course/1/lessons/101/upload-complete")
      .set("Cookie", ownerCookie);
    expect(completeRes.status).toBe(200);
    expect(AuthoringRepository.updateLesson).toHaveBeenLastCalledWith(101, {
      processState: LessonProcessState.UPLOADED,
      failureInfo: null,
    });
  });

  it("validates ContentBlock single-target invariant and replaces blocks", async () => {
    const app = buildApp();
    const ownerCookie = mockAuthUser(10, Role.INSTRUCTOR, "owner@example.com");

    // Two targets set -> 400 from Zod
    expect(
      (
        await request(app)
          .put("/course/1/blocks")
          .set("Cookie", ownerCookie)
          .send({
            target: { courseId: 1, sectionId: 20 },
            blocks: [],
          })
      ).status,
    ).toBe(400);

    // Cross-course sectionId -> 404
    (AuthoringRepository.findCourseOwnership as any).mockResolvedValue({
      id: 1,
      instructorId: 10,
      deletedAt: null,
    });
    (AuthoringRepository.findSectionInCourse as any).mockResolvedValueOnce({
      id: 20,
      courseId: 2,
      deletedAt: null,
    });
    expect(
      (
        await request(app)
          .put("/course/1/blocks")
          .set("Cookie", ownerCookie)
          .send({
            target: { sectionId: 20 },
            blocks: [{ type: BlockType.TEXT, body: "Hello", position: 1 }],
          })
      ).status,
    ).toBe(404);

    // Valid course blocks replacement -> 200
    (AuthoringRepository.replaceContentBlocks as any).mockResolvedValue([
      { id: 1, type: BlockType.HEADING, body: "Overview", position: 1 },
    ]);
    const okRes = await request(app)
      .put("/course/1/blocks")
      .set("Cookie", ownerCookie)
      .send({
        target: { courseId: 1 },
        blocks: [{ type: BlockType.HEADING, body: "Overview", position: 1 }],
      });
    expect(okRes.status).toBe(200);
    expect(okRes.body.blocks).toHaveLength(1);
  });

  it("enforces public read & ADMIN-only write on /styles (and 409 on duplicates)", async () => {
    const app = buildApp();
    (AuthoringRepository.findAllStyles as any).mockResolvedValue([
      { id: 1, name: "کاتا", slug: "kata" },
    ]);
    expect((await request(app).get("/styles")).status).toBe(200);

    // Instructor cannot create style
    const instCookie = mockAuthUser(10, Role.INSTRUCTOR, "inst@example.com");
    expect(
      (
        await request(app)
          .post("/styles")
          .set("Cookie", instCookie)
          .send({ name: "کومیته", slug: "kumite" })
      ).status,
    ).toBe(403);

    // Admin can create, and P2002 returns 409
    const adminCookie = mockAuthUser(1, Role.ADMIN, "admin@example.com");
    (AuthoringRepository.createStyle as any).mockRejectedValueOnce({
      code: "P2002",
    });
    expect(
      (
        await request(app)
          .post("/styles")
          .set("Cookie", adminCookie)
          .send({ name: "کاتا", slug: "kata" })
      ).status,
    ).toBe(409);

    (AuthoringRepository.createStyle as any).mockResolvedValueOnce({
      id: 2,
      name: "کومیته",
      slug: "kumite",
    });
    expect(
      (
        await request(app)
          .post("/styles")
          .set("Cookie", adminCookie)
          .send({ name: "کومیته", slug: "kumite" })
      ).status,
    ).toBe(201);
  });

  it("reads public instructor profile and lets instructors/admins upsert their own", async () => {
    const app = buildApp();

    (AuthoringRepository.findInstructorProfile as any).mockResolvedValueOnce(
      null,
    );
    expect((await request(app).get("/instructors/10/profile")).status).toBe(
      404,
    );

    (AuthoringRepository.findInstructorProfile as any).mockResolvedValueOnce({
      userId: 10,
      bio: "5th Dan Shotokan",
      rank: "5th Dan",
    });
    expect((await request(app).get("/instructors/10/profile")).status).toBe(
      200,
    );

    const userCookie = mockAuthUser(5, Role.USER, "student@example.com");
    expect(
      (
        await request(app)
          .put("/instructor/profile")
          .set("Cookie", userCookie)
          .send({ bio: "Nope" })
      ).status,
    ).toBe(403);

    const instCookie = mockAuthUser(10, Role.INSTRUCTOR, "inst@example.com");
    (AuthoringRepository.upsertInstructorProfile as any).mockResolvedValue({
      userId: 10,
      bio: "Updated bio",
      rank: "6th Dan",
    });
    const upRes = await request(app)
      .put("/instructor/profile")
      .set("Cookie", instCookie)
      .send({ bio: "Updated bio", rank: "6th Dan" });
    expect(upRes.status).toBe(200);
    expect(AuthoringRepository.upsertInstructorProfile).toHaveBeenCalledWith(
      10,
      { bio: "Updated bio", rank: "6th Dan" },
    );
  });
});
