"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PLAYBACK_TICKET_TTL_SEC = void 0;
exports.signPlaybackTicket = signPlaybackTicket;
exports.verifyPlaybackTicket = verifyPlaybackTicket;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
exports.PLAYBACK_TICKET_TTL_SEC = 600;
function getPlaybackSecret() {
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
function signPlaybackTicket(input, ttlSec = exports.PLAYBACK_TICKET_TTL_SEC) {
    const secret = getPlaybackSecret();
    const claims = Object.assign({ cid: input.cid, lid: input.lid, prv: input.prv }, (input.uid !== undefined ? { uid: input.uid } : {}));
    const token = jsonwebtoken_1.default.sign(claims, secret, {
        algorithm: "HS256",
        expiresIn: ttlSec,
    });
    const decoded = jsonwebtoken_1.default.decode(token);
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
function verifyPlaybackTicket(token) {
    const secret = process.env.PLAYBACK_TOKEN_SECRET;
    if (!secret || !token) {
        return null;
    }
    try {
        const decoded = jsonwebtoken_1.default.verify(token, secret, { algorithms: ["HS256"] });
        if (typeof decoded !== "object" || decoded === null) {
            return null;
        }
        const { cid, lid, uid, prv, iat, exp } = decoded;
        const parsedUid = uid === undefined
            ? undefined
            : typeof uid === "number" && Number.isInteger(uid)
                ? uid
                : null;
        if (typeof cid !== "number" ||
            !Number.isInteger(cid) ||
            typeof lid !== "number" ||
            !Number.isInteger(lid) ||
            typeof prv !== "boolean" ||
            typeof iat !== "number" ||
            typeof exp !== "number" ||
            parsedUid === null) {
            return null;
        }
        return Object.assign({ cid,
            lid,
            prv,
            iat,
            exp }, (parsedUid !== undefined ? { uid: parsedUid } : {}));
    }
    catch (_a) {
        return null;
    }
}
//# sourceMappingURL=playbackTicket.js.map