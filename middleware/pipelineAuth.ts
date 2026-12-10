import crypto from "crypto";
import { Role } from "@prisma/client";
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { UserRepository } from "../src/repositories/user.repository";
import { tokenCookieName } from "../utils/createJwt";

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== "string") {
    return null;
  }
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function matchesWorkerToken(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Authorizes pipeline endpoints for either the dedicated PIPELINE_WORKER_TOKEN
 * (Bearer header) or an authenticated ADMIN session cookie. Never allows
 * INSTRUCTOR or USER roles.
 */
export async function pipelineAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const bearer = extractBearerToken(req);
  const workerToken = process.env.PIPELINE_WORKER_TOKEN?.trim();
  if (bearer && workerToken && matchesWorkerToken(bearer, workerToken)) {
    return next();
  }

  const cookieToken: string | undefined = req.cookies?.[tokenCookieName];
  const jwtSecret = process.env.JWT_SECRET;
  if (!cookieToken || !jwtSecret) {
    return res.status(403).json({ message: "Access Denied" }).end();
  }

  try {
    const decoded = jwt.verify(cookieToken, jwtSecret);
    if (typeof decoded !== "object" || decoded === null) {
      return res.status(403).json({ message: "Access Denied" }).end();
    }

    const payload = decoded as { id?: unknown; email?: unknown };
    const user =
      typeof payload.id === "number"
        ? await UserRepository.findById(payload.id)
        : typeof payload.email === "string"
          ? await UserRepository.findByEmail(payload.email)
          : null;

    if (!user || user.role !== Role.ADMIN) {
      return res.status(403).json({ message: "Access Denied" }).end();
    }

    req.user = user;
    return next();
  } catch {
    return res.status(403).json({ message: "Access Denied" }).end();
  }
}
