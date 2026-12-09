import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { UserRepository } from "../src/repositories/user.repository";
import { tokenCookieName } from "../utils/createJwt";

/**
 * Attaches req.user when a valid auth-token cookie is present, or lets the
 * request proceed as an anonymous guest without returning 403.
 */
export async function optionalAuthorization(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const token: string | undefined = req.cookies?.[tokenCookieName];
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, secret);
    if (typeof decoded === "object" && decoded !== null) {
      const payload = decoded as { id?: unknown; email?: unknown };
      const user =
        typeof payload.id === "number"
          ? await UserRepository.findById(payload.id)
          : typeof payload.email === "string"
            ? await UserRepository.findByEmail(payload.email)
            : null;

      if (user) {
        req.user = user;
      }
    }
  } catch {
    // Ignore invalid or expired tokens; caller proceeds as an anonymous guest.
  }

  return next();
}
