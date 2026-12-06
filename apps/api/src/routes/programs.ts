import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { createProgramInvitationSchema } from "@youthbiz/shared";
import * as programService from "../services/program.js";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    return success(res, await programService.getPrograms(req.user!.schoolId, req.user!.role, req.user!.userId));
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    return success(res, await programService.getProgram(req.user!.schoolId, paramId(req), req.user!.role, req.user!.userId));
  } catch (err) {
    next(err);
  }
});

router.get("/:id/enrollments", async (req, res, next) => {
  try {
    const id = paramId(req);
    await programService.assertProgramAccess(req.user!.schoolId, req.user!.role, req.user!.userId, id);
    return success(res, await programService.listEnrollments(req.user!.schoolId, id));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/:id/invitations",
  requireRole("TEACHER", "ADMIN"),
  async (req, res, next) => {
    try {
      const parsed = createProgramInvitationSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
      }

      // Teachers must be assigned to the program to issue invitations.
      if (req.user!.role === "TEACHER") {
        const assignment = await programService.listAssignments(
          req.user!.schoolId,
          paramId(req),
        );
        const isAssigned = assignment.some(
          (a) => a.teacher.id === req.user!.userId,
        );
        if (!isAssigned) {
          return failure(
            res,
            "You are not assigned to this program",
            403,
          );
        }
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
  },
);

export default router;
