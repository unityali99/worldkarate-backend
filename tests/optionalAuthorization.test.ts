import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";

vi.mock("../src/repositories/user.repository", () => ({
  UserRepository: {
    findByEmail: vi.fn(),
    findById: vi.fn(),
  },
}));

import { optionalAuthorization } from "../middleware/optionalAuthorization";
import { UserRepository } from "../src/repositories/user.repository";

const SECRET = process.env.JWT_SECRET!;

function buildApp() {
  const app = express();
  app.use(cookieParser());
  app.get("/check", optionalAuthorization, (req, res) => {
    res.status(200).json({
      authenticated: Boolean(req.user),
      userId: req.user?.id ?? null,
    });
  });
  return app;
}

describe("optionalAuthorization middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("proceeds as guest when cookie is missing", async () => {
    const res = await request(buildApp()).get("/check");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ authenticated: false, userId: null });
    expect(UserRepository.findByEmail).not.toHaveBeenCalled();
    expect(UserRepository.findById).not.toHaveBeenCalled();
  });

  it("attaches req.user when auth-token carries a valid email", async () => {
    (UserRepository.findByEmail as any).mockResolvedValue({
      id: 42,
      email: "student@example.com",
      role: "USER",
    });
    const token = jwt.sign({ email: "student@example.com" }, SECRET);

    const res = await request(buildApp())
      .get("/check")
      .set("Cookie", `auth-token=${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ authenticated: true, userId: 42 });
    expect(UserRepository.findByEmail).toHaveBeenCalledWith(
      "student@example.com",
    );
  });

  it("attaches req.user when auth-token carries a numeric id", async () => {
    (UserRepository.findById as any).mockResolvedValue({
      id: 99,
      email: "phoneuser@example.com",
      role: "USER",
    });
    const token = jwt.sign({ id: 99 }, SECRET);

    const res = await request(buildApp())
      .get("/check")
      .set("Cookie", `auth-token=${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ authenticated: true, userId: 99 });
    expect(UserRepository.findById).toHaveBeenCalledWith(99);
  });

  it("proceeds as guest when cookie is invalid or expired", async () => {
    const expired = jwt.sign({ email: "student@example.com" }, SECRET, {
      expiresIn: -5,
    });

    const badRes = await request(buildApp())
      .get("/check")
      .set("Cookie", "auth-token=not-a-jwt");
    const expRes = await request(buildApp())
      .get("/check")
      .set("Cookie", `auth-token=${expired}`);

    expect(badRes.status).toBe(200);
    expect(badRes.body).toEqual({ authenticated: false, userId: null });
    expect(expRes.status).toBe(200);
    expect(expRes.body).toEqual({ authenticated: false, userId: null });
  });

  it("proceeds as guest when decoded user does not exist in DB", async () => {
    (UserRepository.findByEmail as any).mockResolvedValue(null);
    const token = jwt.sign({ email: "deleted@example.com" }, SECRET);

    const res = await request(buildApp())
      .get("/check")
      .set("Cookie", `auth-token=${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ authenticated: false, userId: null });
  });
});
