import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { rejectReversalRequestSchema } from "@bizbloom/shared";
import * as reversalRequestService from "../services/reversal-request.js";
import * as idempotencyService from "../services/idempotency.js";

const router = Router();

router.use(requireAuth);

// GET /api/reversal-requests?status=PENDING
router.get("/", async (req, res, next) => {
  try {
    const status = reversalRequestService.parseRequestStatus(
      typeof req.query.status === "string" ? req.query.status : undefined,
    );
    if (req.query.status && !status) {
      return failure(res, "Invalid status filter", 400);
    }
    const requests = await reversalRequestService.listReversalRequests(
      req.user!.schoolId,
      req.user!.role,
      req.user!.userId,
      status,
    );
    return success(res, requests);
  } catch (err) {
    next(err);
  }
});

// GET /api/reversal-requests/:id
router.get("/:id", async (req, res, next) => {
  try {
    const request = await reversalRequestService.getReversalRequest(
      req.user!.schoolId,
      paramId(req),
      req.user!.role,
      req.user!.userId,
    );
    return success(res, request);
  } catch (err) {
    next(err);
  }
});

// POST /api/reversal-requests/:id/approve — teacher only
router.post("/:id/approve", requireRole("TEACHER"), async (req, res, next) => {
  try {
    const key = idempotencyService.extractIdempotencyKey(req);
    const requestHash = idempotencyService.hashRequest({ requestId: paramId(req) });
    const result = await idempotencyService.withIdempotency(
      req.user!.schoolId,
      req.user!.userId,
      idempotencyService.IDEMPOTENCY_OPERATIONS.REVERSAL_REQUEST_APPROVE,
      key,
      requestHash,
      async (tx) => {
        const request = await reversalRequestService.approveReversalRequestTx(
          tx,
          req.user!.schoolId,
          paramId(req),
          req.user!.userId,
        );
        return { status: 200, body: request };
      },
    );
    return res.status(result.status).json({ success: true, data: result.body });
  } catch (err) {
    next(err);
  }
});

// POST /api/reversal-requests/:id/reject — teacher only
router.post("/:id/reject", requireRole("TEACHER"), async (req, res, next) => {
  try {
    const parsed = rejectReversalRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const key = idempotencyService.extractIdempotencyKey(req);
    const requestHash = idempotencyService.hashRequest({
      requestId: paramId(req),
      ...parsed.data,
    });
    const result = await idempotencyService.withIdempotency(
      req.user!.schoolId,
      req.user!.userId,
      idempotencyService.IDEMPOTENCY_OPERATIONS.REVERSAL_REQUEST_REJECT,
      key,
      requestHash,
      async (tx) => {
        const request = await reversalRequestService.rejectReversalRequestTx(
          tx,
          req.user!.schoolId,
          paramId(req),
          req.user!.userId,
          parsed.data.reason,
        );
        return { status: 200, body: request };
      },
    );
    return res.status(result.status).json({ success: true, data: result.body });
  } catch (err) {
    next(err);
  }
});

export default router;