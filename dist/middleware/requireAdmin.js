"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAdmin = requireAdmin;
const client_1 = require("@prisma/client");
/**
 * Requires an authenticated ADMIN user on req.user (populated by authorization).
 * Instructors and regular users are denied with 403.
 */
function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== client_1.Role.ADMIN) {
        return res.status(403).json({ message: "Access Denied" }).end();
    }
    return next();
}
//# sourceMappingURL=requireAdmin.js.map