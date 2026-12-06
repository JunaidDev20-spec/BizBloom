import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { reverseExpenseSchema, createReversalRequestSchema } from "@youthbiz/shared";
import * as expenseService from "../services/expense.js";
import * as reversalRequestService from "../services/reversal-request.js";
import * as idempotencyService from "../services/idempotency.js";
import { IDEMPOTENCY_OPERATIONS } from "../services/idempotency.js";

const router = Router();

router.use(requireAuth);

// GET /api/expenses/:id
router.get("/:id", async (req, res, next) => {
  try {
    const expense = await expenseService.getExpense(
      req.user!.schoolId,
      paramId(req),
      req.user!.role,
      req.user!.userId,
    );
    return success(res, expense);
  } catch (err) {
    next(err);
  }
});

// POST /api/expenses/:id/reverse — student only (team member)
router.post("/:id/reverse", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const parsed = reverseExpenseSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const key = idempotencyService.extractIdempotencyKey(req);
    const requestHash = idempotencyService.hashRequest({ expenseId: paramId(req), ...parsed.data });
    const result = await idempotencyService.withIdempotency(
      req.user!.schoolId,
      req.user!.userId,
      idempotencyService.IDEMPOTENCY_OPERATIONS.EXPENSE_REVERSE,
      key,
      requestHash,
      async (tx) => {
        const r = await expenseService.reverseExpenseTx(tx, req.user!.schoolId, paramId(req), req.user!.userId, parsed.data.reversalNote, {
          actorRole: req.user!.role,
        });
        return { status: 200, body: r };
      },
    );
    return res.status(result.status).json({ success: true, data: result.body });
  } catch (err) {
    next(err);
  }
});

// POST /api/expenses/:id/reversal-requests — student only (team member)
router.post("/:id/reversal-requests", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const parsed = createReversalRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const key = idempotencyService.extractIdempotencyKey(req);
    const requestHash = idempotencyService.hashRequest({ expenseId: paramId(req), ...parsed.data });
    const result = await idempotencyService.withIdempotency(
      req.user!.schoolId,
      req.user!.userId,
      idempotencyService.IDEMPOTENCY_OPERATIONS.EXPENSE_REVERSAL_REQUEST,
      key,
      requestHash,
      async (tx) => {
        const request = await reversalRequestService.createExpenseReversalRequestTx(
          tx,
          req.user!.schoolId,
          paramId(req),
          req.user!.userId,
          parsed.data.reason,
        );
        return { status: 201, body: request };
      },
    );
    return res.status(result.status).json({ success: true, data: result.body });
  } catch (err) {
    next(err);
  }
});

export default router;
