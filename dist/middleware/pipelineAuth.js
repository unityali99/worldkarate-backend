"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.pipelineAuth = pipelineAuth;
const crypto_1 = __importDefault(require("crypto"));
const client_1 = require("@prisma/client");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const user_repository_1 = require("../src/repositories/user.repository");
const createJwt_1 = require("../utils/createJwt");
function extractBearerToken(req) {
    const authHeader = req.headers.authorization;
    if (typeof authHeader !== "string") {
        return null;
    }
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : null;
}
function matchesWorkerToken(candidate, expected) {
    const a = Buffer.from(candidate, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length === 0 || a.length !== b.length) {
        return false;
    }
    return crypto_1.default.timingSafeEqual(a, b);
}
/**
 * Authorizes pipeline endpoints for either the dedicated PIPELINE_WORKER_TOKEN
 * (Bearer header) or an authenticated ADMIN session cookie. Never allows
 * INSTRUCTOR or USER roles.
 */
function pipelineAuth(req, res, next) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        const bearer = extractBearerToken(req);
        const workerToken = (_a = process.env.PIPELINE_WORKER_TOKEN) === null || _a === void 0 ? void 0 : _a.trim();
        if (bearer && workerToken && matchesWorkerToken(bearer, workerToken)) {
            return next();
        }
        const cookieToken = (_b = req.cookies) === null || _b === void 0 ? void 0 : _b[createJwt_1.tokenCookieName];
        const jwtSecret = process.env.JWT_SECRET;
        if (!cookieToken || !jwtSecret) {
            return res.status(403).json({ message: "Access Denied" }).end();
        }
        try {
            const decoded = jsonwebtoken_1.default.verify(cookieToken, jwtSecret);
            if (typeof decoded !== "object" || decoded === null) {
                return res.status(403).json({ message: "Access Denied" }).end();
            }
            const payload = decoded;
            const user = typeof payload.id === "number"
                ? yield user_repository_1.UserRepository.findById(payload.id)
                : typeof payload.email === "string"
                    ? yield user_repository_1.UserRepository.findByEmail(payload.email)
                    : null;
            if (!user || user.role !== client_1.Role.ADMIN) {
                return res.status(403).json({ message: "Access Denied" }).end();
            }
            req.user = user;
            return next();
        }
        catch (_c) {
            return res.status(403).json({ message: "Access Denied" }).end();
        }
    });
}
//# sourceMappingURL=pipelineAuth.js.map