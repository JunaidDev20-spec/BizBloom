import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { suspendBusinessSchema } from "@youthbiz/shared";
import * as businessService from "../services/business.js";
import * as auditService from "../services/audit.js";
import * as idempotencyService from "../services/idempotency.js";
import { acquireBusinessLock } from "../services/business-lock.js";

const router = Router();

router.use(requireAuth, requireRole("TEACHER", "ADMIN"));

// GET /api/teacher/businesses/pending
router.get("/businesses/pending", async (req, res, next) => {
  try {
    const businesses = await businessService.getPendingBusinesses(
      req.user!.schoolId,
      req.user!.role,
      req.user!.userId,
    );
    return success(res, businesses);
  } catch (err) {
    next(err);
  }
});

// GET /api/teacher/businesses/:id/audit-logs
router.get("/businesses/:id/audit-logs", async (req, res, next) => {
  try {
    const logs = await auditService.getBusinessAuditLogs(
      req.user!.schoolId,
      paramId(req),
      req.user!.role,
      req.user!.userId,
    );
    return success(res, logs);
  } catch (err) {
    next(err);
  }
});

// POST /api/teacher/businesses/:id/suspend
router.post("/businesses/:id/suspend", async (req, res, next) => {
  try {
    const parsed = suspendBusinessSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const key = idempotencyService.extractIdempotencyKey(req);
    const requestHash = idempotencyService.hashRequest({ businessId: paramId(req), ...parsed.data });
    const result = await idempotencyService.withIdempotency(
      req.user!.schoolId,
      req.user!.userId,
      idempotencyService.IDEMPOTENCY_OPERATIONS.BUSINESS_SUSPEND,
      key,
      requestHash,
      async (tx) => {
        await acquireBusinessLock(tx, paramId(req));
        const business = await businessService.suspendBusinessTx(
          tx,
          req.user!.schoolId,
          req.user!.role,
          paramId(req),
          req.user!.userId,
          parsed.data.reason,
        );
        return { status: 200, body: business };
      },
    );
    return res.status(result.status).json({ success: true, data: result.body });
  } catch (err) {
    next(err);
  }
});

export default router;
