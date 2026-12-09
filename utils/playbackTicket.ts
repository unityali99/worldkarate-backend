import jwt from "jsonwebtoken";

export const PLAYBACK_TICKET_TTL_SEC = 600;

export interface PlaybackTicketInput {
  cid: number;
  lid: number;
  uid?: number;
  prv: boolean;
}

export interface PlaybackTicketPayload extends PlaybackTicketInput {
  iat: number;
  exp: number;
}

export interface SignedPlaybackTicket {
  token: string;
  expiresAt: string;
}

function getPlaybackSecret(): string {
  const secret = process.env.PLAYBACK_TOKEN_SECRET;
  if (!secret) {
    throw new Error("PLAYBACK_TOKEN_SECRET is not configured");
  }
  return secret;
}

/**
 * Signs a short-lived HS256 playback ticket authorizing manifest & key reads
 * for a single (courseId, lessonId) pair without exposing user login cookies.
 */
export function signPlaybackTicket(
  input: PlaybackTicketInput,
  ttlSec = PLAYBACK_TICKET_TTL_SEC,
): SignedPlaybackTicket {
  const secret = getPlaybackSecret();
  const claims: PlaybackTicketInput = {
    cid: input.cid,
    lid: input.lid,
    prv: input.prv,
    ...(input.uid !== undefined ? { uid: input.uid } : {}),
  };

  const token = jwt.sign(claims, secret, {
    algorithm: "HS256",
    expiresIn: ttlSec,
  });

  const decoded = jwt.decode(token) as { exp?: number } | null;
  if (!decoded || typeof decoded.exp !== "number") {
    throw new Error("Failed to extract expiration from signed playback ticket");
  }

  return {
    token,
    expiresAt: new Date(decoded.exp * 1000).toISOString(),
  };
}

/**
 * Verifies an HS256 playback ticket and validates its claim types.
 * Returns null on missing secret, expiry, signature mismatch, or malformed claims.
 */
export function verifyPlaybackTicket(
  token: string,
): PlaybackTicketPayload | null {
  const secret = process.env.PLAYBACK_TOKEN_SECRET;
  if (!secret || !token) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, secret, { algorithms: ["HS256"] });
    if (typeof decoded !== "object" || decoded === null) {
      return null;
    }

    const { cid, lid, uid, prv, iat, exp } = decoded as Record<string, unknown>;
    const parsedUid =
      uid === undefined
        ? undefined
        : typeof uid === "number" && Number.isInteger(uid)
          ? uid
          : null;
    if (
      typeof cid !== "number" ||
      !Number.isInteger(cid) ||
      typeof lid !== "number" ||
      !Number.isInteger(lid) ||
      typeof prv !== "boolean" ||
      typeof iat !== "number" ||
      typeof exp !== "number" ||
      parsedUid === null
    ) {
      return null;
    }

    return {
      cid,
      lid,
      prv,
      iat,
      exp,
      ...(parsedUid !== undefined ? { uid: parsedUid } : {}),
    };
  } catch {
    return null;
  }
}
