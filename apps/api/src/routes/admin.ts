import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  createAcademicYearSchema,
  updateAcademicYearSchema,
  createEnterpriseProgramSchema,
  updateEnterpriseProgramSchema,
  updateEnterpriseProgramStatusSchema,
  assignTeacherSchema,
  enrollStudentSchema,
  createProgramInvitationSchema,
} from "@bizbloom/shared";
import * as academicYearService from "../services/academic-year.js";
import * as programService from "../services/program.js";
import * as planService from "../services/business-plan.js";
import * as dashboardService from "../services/admin-dashboard.js";

const router = Router();

router.use(requireAuth, requireRole("ADMIN"));

router.get("/dashboard", async (req, res, next) => {
  try {
    const dashboard = await dashboardService.getAdminDashboard(req.user!.schoolId);
    return success(res, dashboard);
  } catch (err) {
    next(err);
  }
});

router.get("/academic-years", async (req, res, next) => {
  try {
    return success(res, await academicYearService.getAcademicYears(req.user!.schoolId));
  } catch (err) {
    next(err);
  }
});

router.post("/academic-years", async (req, res, next) => {
  try {
    const parsed = createAcademicYearSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const year = await academicYearService.createAcademicYear(
      req.user!.schoolId,
      req.user!.userId,
      parsed.data,
    );
    return success(res, year, 201);
  } catch (err) {
    next(err);
  }
});

router.get("/academic-years/:id", async (req, res, next) => {
  try {
    return success(res, await academicYearService.getAcademicYear(req.user!.schoolId, paramId(req)));
  } catch (err) {
    next(err);
  }
});

router.patch("/academic-years/:id", async (req, res, next) => {
  try {
    const parsed = updateAcademicYearSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const year = await academicYearService.updateAcademicYear(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
      parsed.data,
    );
    return success(res, year);
  } catch (err) {
    next(err);
  }
});

router.post("/academic-years/:id/activate", async (req, res, next) => {
  try {
    const year = await academicYearService.activateAcademicYear(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
    );
    return success(res, year);
  } catch (err) {
    next(err);
  }
});

router.get("/students", async (req, res, next) => {
  try {
    return success(res, await programService.listStudents(req.user!.schoolId));
  } catch (err) {
    next(err);
  }
});

router.get("/teachers", async (req, res, next) => {
  try {
    return success(res, await programService.listTeachers(req.user!.schoolId));
  } catch (err) {
    next(err);
  }
});

router.get("/programs", async (req, res, next) => {
  try {
    return success(res, await programService.getPrograms(req.user!.schoolId, "ADMIN", req.user!.userId));
  } catch (err) {
    next(err);
  }
});

router.post("/programs", async (req, res, next) => {
  try {
    const parsed = createEnterpriseProgramSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const program = await programService.createProgram(
      req.user!.schoolId,
      req.user!.userId,
      parsed.data,
    );
    return success(res, program, 201);
  } catch (err) {
    next(err);
  }
});

router.get("/programs/:id", async (req, res, next) => {
  try {
    return success(res, await programService.getProgram(req.user!.schoolId, paramId(req), "ADMIN", req.user!.userId));
  } catch (err) {
    next(err);
  }
});

router.patch("/programs/:id", async (req, res, next) => {
  try {
    const parsed = updateEnterpriseProgramSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const program = await programService.updateProgram(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
      parsed.data,
    );
    return success(res, program);
  } catch (err) {
    next(err);
  }
});

router.post("/programs/:id/status", async (req, res, next) => {
  try {
    const parsed = updateEnterpriseProgramStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const program = await programService.updateProgramStatus(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
      parsed.data.status,
    );
    return success(res, program);
  } catch (err) {
    next(err);
  }
});

router.get("/programs/:id/teachers", async (req, res, next) => {
  try {
    const id = paramId(req);
    await programService.getProgram(req.user!.schoolId, id, "ADMIN", req.user!.userId);
    return success(res, await programService.listTeachers(req.user!.schoolId));
  } catch (err) {
    next(err);
  }
});

router.get("/programs/:id/assignments", async (req, res, next) => {
  try {
    return success(res, await programService.listAssignments(req.user!.schoolId, paramId(req)));
  } catch (err) {
    next(err);
  }
});

router.post("/programs/:id/assignments", async (req, res, next) => {
  try {
    const parsed = assignTeacherSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const assignment = await programService.assignTeacher(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
      parsed.data.teacherId,
    );
    return success(res, assignment, 201);
  } catch (err) {
    next(err);
  }
});

router.delete("/programs/:id/assignments/:teacherId", async (req, res, next) => {
  try {
    const result = await programService.unassignTeacher(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req, "id"),
      paramId(req, "teacherId"),
    );
    return success(res, result);
  } catch (err) {
    next(err);
  }
});

router.get("/programs/:id/students", async (req, res, next) => {
  try {
    const id = paramId(req);
    await programService.getProgram(req.user!.schoolId, id, "ADMIN", req.user!.userId);
    return success(res, await programService.listStudents(req.user!.schoolId));
  } catch (err) {
    next(err);
  }
});

router.get("/programs/:id/enrollments", async (req, res, next) => {
  try {
    return success(res, await programService.listEnrollments(req.user!.schoolId, paramId(req)));
  } catch (err) {
    next(err);
  }
});

router.post("/programs/:id/enrollments", async (req, res, next) => {
  try {
    const parsed = enrollStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const enrollment = await programService.enrollStudent(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
      parsed.data.studentId,
    );
    return success(res, enrollment, 201);
  } catch (err) {
    next(err);
  }
});

router.post("/programs/:id/enrollments/:enrollmentId/withdraw", async (req, res, next) => {
  try {
    const enrollment = await programService.withdrawEnrollment(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req, "id"),
      paramId(req, "enrollmentId"),
    );
    return success(res, enrollment);
  } catch (err) {
    next(err);
  }
});

router.post("/programs/:id/invitations", async (req, res, next) => {
  try {
    const parsed = createProgramInvitationSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const result = await programService.createProgramInvitation(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
      {
        cohortId: parsed.data.cohortId,
        teamId: parsed.data.teamId,
        expiresInHours: parsed.data.expiresInHours,
      },
    );
    return success(res, result, 201);
  } catch (err) {
    next(err);
  }
});

router.get("/programs/:id/plans", async (req, res, next) => {
  try {
    const programId = paramId(req);
    return success(res, await planService.getBusinessPlansForReview(req.user!.schoolId, "ADMIN", req.user!.userId, programId));
  } catch (err) {
    next(err);
  }
});

export default router;