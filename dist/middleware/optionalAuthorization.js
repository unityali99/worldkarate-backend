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
exports.optionalAuthorization = optionalAuthorization;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const user_repository_1 = require("../src/repositories/user.repository");
const createJwt_1 = require("../utils/createJwt");
/**
 * Attaches req.user when a valid auth-token cookie is present, or lets the
 * request proceed as an anonymous guest without returning 403.
 */
function optionalAuthorization(req, _res, next) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const token = (_a = req.cookies) === null || _a === void 0 ? void 0 : _a[createJwt_1.tokenCookieName];
        const secret = process.env.JWT_SECRET;
        if (!token || !secret) {
            return next();
        }
        try {
            const decoded = jsonwebtoken_1.default.verify(token, secret);
            if (typeof decoded === "object" && decoded !== null) {
                const payload = decoded;
                const user = typeof payload.id === "number"
                    ? yield user_repository_1.UserRepository.findById(payload.id)
                    : typeof payload.email === "string"
                        ? yield user_repository_1.UserRepository.findByEmail(payload.email)
                        : null;
                if (user) {
                    req.user = user;
                }
            }
        }
        catch (_b) {
            // Ignore invalid or expired tokens; caller proceeds as an anonymous guest.
        }
        return next();
    });
}
//# sourceMappingURL=optionalAuthorization.js.map