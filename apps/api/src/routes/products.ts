import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { stockInSchema, updateProductSchema } from "@bizbloom/shared";
import * as productService from "../services/product.js";
import * as inventoryService from "../services/inventory.js";
import * as idempotencyService from "../services/idempotency.js";
import { IDEMPOTENCY_OPERATIONS } from "../services/idempotency.js";

const router = Router();

router.use(requireAuth);

// GET /api/products/:id
router.get("/:id", async (req, res, next) => {
  try {
    const product = await productService.getProduct(
      req.user!.schoolId,
      paramId(req),
      req.user!.role,
      req.user!.userId,
    );
    return success(res, product);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/products/:id — student only (team member)
router.patch("/:id", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const parsed = updateProductSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const key = idempotencyService.extractIdempotencyKey(req);
    const requestHash = idempotencyService.hashRequest({ productId: paramId(req), ...parsed.data });
    const result = await idempotencyService.withIdempotency(
      req.user!.schoolId,
      req.user!.userId,
      idempotencyService.IDEMPOTENCY_OPERATIONS.PRODUCT_UPDATE,
      key,
      requestHash,
      async (tx) => {
        const product = await productService.updateProductTx(
          tx,
          req.user!.schoolId,
          paramId(req),
          req.user!.userId,
          parsed.data,
        );
        return { status: 200, body: product };
      },
    );
    return res.status(result.status).json({ success: true, data: result.body });
  } catch (err) {
    next(err);
  }
});

// POST /api/products/:id/stock-in — student only (team member)
router.post("/:id/stock-in", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const parsed = stockInSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const key = idempotencyService.extractIdempotencyKey(req);
    const requestHash = idempotencyService.hashRequest({ productId: paramId(req), ...parsed.data });
    const result = await idempotencyService.withIdempotency(
      req.user!.schoolId,
      req.user!.userId,
      idempotencyService.IDEMPOTENCY_OPERATIONS.STOCK_IN,
      key,
      requestHash,
      async (tx) => {
        const balance = await inventoryService.stockInTx(tx, req.user!.schoolId, paramId(req), req.user!.userId, parsed.data);
        return { status: 201, body: balance };
      },
    );
    return res.status(result.status).json({ success: true, data: result.body });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:id/inventory
router.get("/:id/inventory", async (req, res, next) => {
  try {
    const balance = await inventoryService.getInventoryBalance(
      req.user!.schoolId,
      paramId(req),
      req.user!.role,
      req.user!.userId,
    );
    return success(res, balance);
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:id/inventory/movements
router.get("/:id/inventory/movements", async (req, res, next) => {
  try {
    const movements = await inventoryService.getInventoryMovements(
      req.user!.schoolId,
      paramId(req),
      req.user!.role,
      req.user!.userId,
    );
    return success(res, movements);
  } catch (err) {
    next(err);
  }
});

export default router;
