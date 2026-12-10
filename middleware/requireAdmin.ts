import { Role } from "@prisma/client";
import { Request, Response, NextFunction } from "express";

/**
 * Requires an authenticated ADMIN user on req.user (populated by authorization).
 * Instructors and regular users are denied with 403.
 */
export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!req.user || req.user.role !== Role.ADMIN) {
    return res.status(403).json({ message: "Access Denied" }).end();
  }
  return next();
}
