import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";
import { Role } from "@prisma/client";

vi.mock("../src/repositories/user.repository", () => ({
  UserRepository: {
    findByEmail: vi.fn(),
    findById: vi.fn(),
  },
}));

import { pipelineAuth } from "../middleware/pipelineAuth";
import { UserRepository } from "../src/repositories/user.repository";

const JWT_SECRET = process.env.JWT_SECRET!;
const WORKER_TOKEN = process.env.PIPELINE_WORKER_TOKEN!;

function buildApp() {
  const app = express();
  app.use(cookieParser());
  app.get("/pipeline/test", pipelineAuth, (_req, res) => {
    res.status(200).json({ ok: true });
  });
  return app;
}

describe("pipelineAuth middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows valid Bearer PIPELINE_WORKER_TOKEN without hitting UserRepository", async () => {
    const res = await request(buildApp())
      .get("/pipeline/test")
      .set("Authorization", `Bearer ${WORKER_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(UserRepository.findById).not.toHaveBeenCalled();
    expect(UserRepository.findByEmail).not.toHaveBeenCalled();
  });

  it("rejects wrong Bearer token with 403", async () => {
    const res = await request(buildApp())
      .get("/pipeline/test")
      .set("Authorization", "Bearer wrong-token");

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ message: "Access Denied" });
  });

  it("allows ADMIN session cookie", async () => {
    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 1,
      email: "admin@worldkarate.com",
      role: Role.ADMIN,
    });
    const cookie = jwt.sign({ email: "admin@worldkarate.com" }, JWT_SECRET);

    const res = await request(buildApp())
      .get("/pipeline/test")
      .set("Cookie", `auth-token=${cookie}`);

    expect(res.status).toBe(200);
  });

  it("rejects INSTRUCTOR and USER session cookies with 403", async () => {
    const app = buildApp();

    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 2,
      email: "instructor@worldkarate.com",
      role: Role.INSTRUCTOR,
    });
    const instCookie = jwt.sign(
      { email: "instructor@worldkarate.com" },
      JWT_SECRET,
    );
    expect(
      (await request(app).get("/pipeline/test").set("Cookie", `auth-token=${instCookie}`))
        .status,
    ).toBe(403);

    (UserRepository.findById as any).mockResolvedValue({
      id: 3,
      email: "student@worldkarate.com",
      role: Role.USER,
    });
    const userCookie = jwt.sign({ id: 3 }, JWT_SECRET);
    expect(
      (await request(app).get("/pipeline/test").set("Cookie", `auth-token=${userCookie}`))
        .status,
    ).toBe(403);
  });

  it("rejects unauthenticated requests with 403", async () => {
    const res = await request(buildApp()).get("/pipeline/test");
    expect(res.status).toBe(403);
  });
});
