import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { businessPlanInputSchema, reviewBusinessPlanSchema } from "@youthbiz/shared";
import * as planService from "../services/business-plan.js";

const router = Router();

router.use(requireAuth);

router.get("/mine", requireRole("STUDENT"), async (req, res, next) => {
  try {
    return success(res, await planService.getMyBusinessPlans(req.user!.schoolId, req.user!.userId));
  } catch (err) {
    next(err);
  }
});

router.post("/", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const parsed = businessPlanInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const plan = await planService.saveBusinessPlan(
      req.user!.schoolId,
      req.user!.userId,
      parsed.data,
    );
    return success(res, plan, 201);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/submit", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const plan = await planService.submitBusinessPlan(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
    );
    return success(res, plan);
  } catch (err) {
    next(err);
  }
});

router.get("/", requireRole("TEACHER", "ADMIN"), async (req, res, next) => {
  try {
    const programId = typeof req.query.programId === "string" ? req.query.programId : undefined;
    return success(res, await planService.getBusinessPlansForReview(req.user!.schoolId, req.user!.role, req.user!.userId, programId));
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    return success(res, await planService.getBusinessPlan(req.user!.schoolId, req.user!.role, req.user!.userId, paramId(req)));
  } catch (err) {
    next(err);
  }
});

router.post("/:id/review", requireRole("TEACHER"), async (req, res, next) => {
  try {
    const parsed = reviewBusinessPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const plan = await planService.reviewBusinessPlan(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
      parsed.data.decision,
      parsed.data.feedback,
    );
    return success(res, plan);
  } catch (err) {
    next(err);
  }
});

export default router;