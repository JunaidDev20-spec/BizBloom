import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  recordGuardianConsentSchema,
  verifyGuardianConsentSchema,
  withdrawGuardianConsentSchema,
} from "@bizbloom/shared";
import * as consentService from "../services/guardian-consent.js";

const router = Router();

router.use(requireAuth);

router.get("/mine", requireRole("STUDENT"), async (req, res, next) => {
  try {
    return success(res, await consentService.getMyConsents(req.user!.schoolId, req.user!.userId));
  } catch (err) {
    next(err);
  }
});

router.get("/", requireRole("TEACHER", "ADMIN"), async (req, res, next) => {
  try {
    const programId = typeof req.query.programId === "string" ? req.query.programId : undefined;
    return success(res, await consentService.listConsents(req.user!.schoolId, req.user!.role, req.user!.userId, programId));
  } catch (err) {
    next(err);
  }
});

router.post("/", requireRole("TEACHER", "ADMIN"), async (req, res, next) => {
  try {
    const parsed = recordGuardianConsentSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const consent = await consentService.recordConsent(
      req.user!.schoolId,
      req.user!.userId,
      req.user!.role,
      parsed.data,
    );
    return success(res, consent, 201);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/verify", requireRole("TEACHER", "ADMIN"), async (req, res, next) => {
  try {
    const parsed = verifyGuardianConsentSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const consent = await consentService.verifyConsent(
      req.user!.schoolId,
      req.user!.userId,
      req.user!.role,
      paramId(req),
      parsed.data.verificationMethod,
      parsed.data.verificationEvidence,
    );
    return success(res, consent);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/withdraw", requireRole("TEACHER", "ADMIN"), async (req, res, next) => {
  try {
    const parsed = withdrawGuardianConsentSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const consent = await consentService.withdrawConsent(
      req.user!.schoolId,
      req.user!.userId,
      req.user!.role,
      paramId(req),
      parsed.data.reason,
    );
    return success(res, consent);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    return success(res, await consentService.getConsent(req.user!.schoolId, req.user!.role, req.user!.userId, paramId(req)));
  } catch (err) {
    next(err);
  }
});

export default router;