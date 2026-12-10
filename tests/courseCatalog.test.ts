import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";
import { Role } from "@prisma/client";

vi.mock("../src/repositories/course.repository", () => ({
  CourseRepository: {
    findPublishedCatalog: vi.fn(),
    findCourseDetailById: vi.fn(),
    findManageableCourses: vi.fn(),
    findById: vi.fn(),
    findByIds: vi.fn(),
    findByUserId: vi.fn(),
    countReadyLessons: vi.fn(),
    create: vi.fn(),
    updateById: vi.fn(),
    updateCourseWithStyles: vi.fn(),
    softDeleteById: vi.fn(),
  },
}));

vi.mock("../src/repositories/user.repository", () => ({
  UserRepository: {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    findEnrolledCourseIds: vi.fn(),
  },
}));

import courseRoutes from "../src/routes/course.routes";
import { errorHandler } from "../middleware/errorHandler";
import { CourseRepository } from "../src/repositories/course.repository";
import { UserRepository } from "../src/repositories/user.repository";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(courseRoutes);
  app.use(errorHandler);
  return app;
}

function cookieFor(email: string) {
  return `auth-token=${jwt.sign({ email }, process.env.JWT_SECRET!)}`;
}

describe("Course Catalog, Ownership & Publishing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /fetch-course passes optional ?style= filter to findPublishedCatalog", async () => {
    (CourseRepository.findPublishedCatalog as any).mockResolvedValue([
      { id: 1, title: "Shotokan Kata" },
    ]);

    const allRes = await request(buildApp()).get("/fetch-course");
    expect(allRes.status).toBe(200);
    expect(CourseRepository.findPublishedCatalog).toHaveBeenLastCalledWith(
      undefined,
    );

    const kataRes = await request(buildApp()).get("/fetch-course?style=kata");
    expect(kataRes.status).toBe(200);
    expect(CourseRepository.findPublishedCatalog).toHaveBeenLastCalledWith(
      "kata",
    );
  });

  it("GET /fetch-course/:courseId hides drafts/deleted from guests, allows draft preview for owner/admin", async () => {
    const app = buildApp();
    expect((await request(app).get("/fetch-course/abc")).status).toBe(400);

    // Deleted course -> 404 even for admin
    (CourseRepository.findCourseDetailById as any).mockResolvedValueOnce({
      id: 1,
      publishedAt: new Date(),
      deletedAt: new Date(),
      instructorId: 10,
    });
    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 1,
      email: "admin@example.com",
      role: Role.ADMIN,
    });
    expect(
      (
        await request(app)
          .get("/fetch-course/1")
          .set("Cookie", cookieFor("admin@example.com"))
      ).status,
    ).toBe(404);

    // Draft course -> 404 for guest, 200 for owning instructor
    (CourseRepository.findCourseDetailById as any).mockResolvedValue({
      id: 2,
      title: "Draft Course",
      publishedAt: null,
      deletedAt: null,
      instructorId: 10,
    });
    expect((await request(app).get("/fetch-course/2")).status).toBe(404);

    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 10,
      email: "owner@example.com",
      role: Role.INSTRUCTOR,
    });
    const ownerRes = await request(app)
      .get("/fetch-course/2")
      .set("Cookie", cookieFor("owner@example.com"));
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.id).toBe(2);
  });

  it("GET /instructor/courses scopes instructors to own courses and gives admins all", async () => {
    const app = buildApp();
    (CourseRepository.findManageableCourses as any).mockResolvedValue([]);

    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 10,
      email: "inst@example.com",
      role: Role.INSTRUCTOR,
    });
    (UserRepository.findById as any).mockResolvedValue({
      id: 10,
      email: "inst@example.com",
      role: Role.INSTRUCTOR,
    });
    expect(
      (
        await request(app)
          .get("/instructor/courses")
          .set("Cookie", cookieFor("inst@example.com"))
      ).status,
    ).toBe(200);
    expect(CourseRepository.findManageableCourses).toHaveBeenLastCalledWith(10);

    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 1,
      email: "admin@example.com",
      role: Role.ADMIN,
    });
    (UserRepository.findById as any).mockResolvedValue({
      id: 1,
      email: "admin@example.com",
      role: Role.ADMIN,
    });
    expect(
      (
        await request(app)
          .get("/instructor/courses")
          .set("Cookie", cookieFor("admin@example.com"))
      ).status,
    ).toBe(200);
    expect(CourseRepository.findManageableCourses).toHaveBeenLastCalledWith();
  });

  it("PATCH /course/:id enforces ownership and updates styles", async () => {
    const app = buildApp();
    (CourseRepository.findById as any).mockResolvedValue({
      id: 1,
      instructorId: 10,
      deletedAt: null,
    });

    // Different instructor -> 403
    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 99,
      email: "other@example.com",
      role: Role.INSTRUCTOR,
    });
    (UserRepository.findById as any).mockResolvedValue({
      id: 99,
      email: "other@example.com",
      role: Role.INSTRUCTOR,
    });
    expect(
      (
        await request(app)
          .patch("/course/1")
          .set("Cookie", cookieFor("other@example.com"))
          .send({ price: 500000 })
      ).status,
    ).toBe(403);

    // Owner instructor -> 200
    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 10,
      email: "owner@example.com",
      role: Role.INSTRUCTOR,
    });
    (UserRepository.findById as any).mockResolvedValue({
      id: 10,
      email: "owner@example.com",
      role: Role.INSTRUCTOR,
    });
    (CourseRepository.updateCourseWithStyles as any).mockResolvedValue({
      id: 1,
      price: 500000,
    });

    const okRes = await request(app)
      .patch("/course/1")
      .set("Cookie", cookieFor("owner@example.com"))
      .send({ price: 500000, styleIds: [1, 2] });
    expect(okRes.status).toBe(200);
    expect(CourseRepository.updateCourseWithStyles).toHaveBeenCalledWith(
      1,
      { price: 500000 },
      [1, 2],
    );
  });

  it("POST /course/:id/publish requires at least one READY lesson to publish", async () => {
    const app = buildApp();
    (CourseRepository.findById as any).mockResolvedValue({
      id: 1,
      instructorId: 10,
      deletedAt: null,
    });
    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 10,
      email: "owner@example.com",
      role: Role.INSTRUCTOR,
    });
    (UserRepository.findById as any).mockResolvedValue({
      id: 10,
      email: "owner@example.com",
      role: Role.INSTRUCTOR,
    });

    (CourseRepository.countReadyLessons as any).mockResolvedValueOnce(0);
    expect(
      (
        await request(app)
          .post("/course/1/publish")
          .set("Cookie", cookieFor("owner@example.com"))
          .send({ published: true })
      ).status,
    ).toBe(400);

    (CourseRepository.countReadyLessons as any).mockResolvedValueOnce(2);
    (CourseRepository.updateById as any).mockResolvedValueOnce({
      id: 1,
      publishedAt: new Date(),
    });
    const pubRes = await request(app)
      .post("/course/1/publish")
      .set("Cookie", cookieFor("owner@example.com"))
      .send({ published: true });
    expect(pubRes.status).toBe(200);
    expect(CourseRepository.updateById).toHaveBeenCalledWith(1, {
      publishedAt: expect.any(Date),
    });
  });

  it("DELETE /delete-course/:courseId performs soft delete and enforces ownership", async () => {
    const app = buildApp();
    (CourseRepository.findById as any).mockResolvedValue({
      id: 1,
      instructorId: 10,
      deletedAt: null,
    });
    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 10,
      email: "owner@example.com",
      role: Role.INSTRUCTOR,
    });
    (UserRepository.findById as any).mockResolvedValue({
      id: 10,
      email: "owner@example.com",
      role: Role.INSTRUCTOR,
    });
    (CourseRepository.softDeleteById as any).mockResolvedValue({ id: 1 });

    const res = await request(app)
      .delete("/delete-course/1")
      .set("Cookie", cookieFor("owner@example.com"));

    expect(res.status).toBe(200);
    expect(CourseRepository.softDeleteById).toHaveBeenCalledWith(1);
  });

  it("GET /admin/fetch-course/:email allows ADMIN and denies INSTRUCTOR with 403", async () => {
    const app = buildApp();

    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 10,
      email: "inst@example.com",
      role: Role.INSTRUCTOR,
    });
    expect(
      (
        await request(app)
          .get("/admin/fetch-course/student@example.com")
          .set("Cookie", cookieFor("inst@example.com"))
      ).status,
    ).toBe(403);

    (UserRepository.findByEmail as any)
      .mockResolvedValueOnce({
        id: 1,
        email: "admin@example.com",
        role: Role.ADMIN,
      })
      .mockResolvedValueOnce({
        id: 7,
        email: "student@example.com",
        role: Role.USER,
      });
    (UserRepository.findEnrolledCourseIds as any).mockResolvedValue([
      { courseId: 1 },
    ]);
    (CourseRepository.findByIds as any).mockResolvedValue([{ id: 1 }]);

    const okRes = await request(app)
      .get("/admin/fetch-course/student@example.com")
      .set("Cookie", cookieFor("admin@example.com"));
    expect(okRes.status).toBe(200);
  });
});
