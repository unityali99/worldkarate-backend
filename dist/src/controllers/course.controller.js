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
Object.defineProperty(exports, "__esModule", { value: true });
exports.CourseController = void 0;
const course_service_1 = require("../services/course.service");
function parsePositiveInt(raw) {
    if (!raw || !/^\d+$/.test(raw)) {
        return null;
    }
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : null;
}
class CourseController {
    static getAll(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const styleSlug = typeof req.query.style === "string" && req.query.style.trim()
                ? req.query.style.trim()
                : undefined;
            const courses = yield course_service_1.CourseService.getAllCourses(styleSlug);
            return res.status(200).json(courses);
        });
    }
    static getById(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.courseId);
            if (courseId === null) {
                return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
            }
            const result = yield course_service_1.CourseService.getCourseById(courseId, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json(result.course);
        });
    }
    static getManageable(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courses = yield course_service_1.CourseService.getManageableCourses(req.user);
            return res.status(200).json({ courses });
        });
    }
    static create(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const result = yield course_service_1.CourseService.createCourse(req.body, req.user);
            return res.status(200).json(result);
        });
    }
    static update(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            if (courseId === null) {
                return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
            }
            const result = yield course_service_1.CourseService.updateCourse(courseId, req.body, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ course: result.course });
        });
    }
    static publish(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.id);
            if (courseId === null) {
                return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
            }
            const result = yield course_service_1.CourseService.setCoursePublished(courseId, req.body.published, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json({ course: result.course });
        });
    }
    static delete(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const courseId = parsePositiveInt(req.params.courseId);
            if (courseId === null) {
                return res.status(400).json({ message: "شناسه دوره نامعتبر است" });
            }
            const result = yield course_service_1.CourseService.deleteCourse(courseId, req.user);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json(result);
        });
    }
    static getUserCourses(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const user = req.user || req.body.user;
            const courses = yield course_service_1.CourseService.getUserCourses(user.id);
            return res.status(200).json(courses);
        });
    }
    static getAdminCoursesByEmail(req, res) {
        return __awaiter(this, void 0, void 0, function* () {
            const email = req.params.email;
            const result = yield course_service_1.CourseService.getAdminCoursesByEmail(email);
            if (result.status !== 200) {
                return res.status(result.status).json({ message: result.message });
            }
            return res.status(200).json(result.courses);
        });
    }
}
exports.CourseController = CourseController;
//# sourceMappingURL=course.controller.js.map