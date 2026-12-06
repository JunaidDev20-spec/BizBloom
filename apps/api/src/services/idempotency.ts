import crypto from "crypto";
import prisma from "../lib/prisma.js";
import { HttpError } from "../lib/errors.js";
import type { Prisma } from "@prisma/client";

export const IDEMPOTENCY_OPERATIONS = {
  SALE_CREATE: "SALE_CREATE",
  EXPENSE_CREATE: "EXPENSE_CREATE",
  STOCK_IN: "STOCK_IN",
  PRODUCT_CREATE: "PRODUCT_CREATE",
  PRODUCT_UPDATE: "PRODUCT_UPDATE",
  SALE_REVERSE: "SALE_REVERSE",
  EXPENSE_REVERSE: "EXPENSE_REVERSE",
  SALE_REVERSAL_REQUEST: "SALE_REVERSAL_REQUEST",
  EXPENSE_REVERSAL_REQUEST: "EXPENSE_REVERSAL_REQUEST",
  REVERSAL_REQUEST_APPROVE: "REVERSAL_REQUEST_APPROVE",
  REVERSAL_REQUEST_REJECT: "REVERSAL_REQUEST_REJECT",
  BUSINESS_APPROVE: "BUSINESS_APPROVE",
  BUSINESS_REJECT: "BUSINESS_REJECT",
  BUSINESS_SUSPEND: "BUSINESS_SUSPEND",
} as const;
export type IdempotencyOperation = (typeof IDEMPOTENCY_OPERATIONS)[keyof typeof IDEMPOTENCY_OPERATIONS];

export function hashRequest(body: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(body ?? {})).digest("hex");
}

/**
 * Delete idempotency records that expired more than `retentionHours` ago.
 * COMPLETED and EXPIRED rows are safe to remove after the retention window.
 * PROCESSING rows are never deleted here; they are reclaimed by the advisory
 * lock path only after the original transaction is known to be finished.
 */
export async function cleanupExpiredIdempotencyKeys(retentionHours = 24): Promise<number> {
  const cutoff = new Date(Date.now() - retentionHours * 60 * 60 * 1000);
  const result = await prisma.idempotencyKey.deleteMany({
    where: {
      expiresAt: { lt: cutoff },
      status: { in: ["COMPLETED", "EXPIRED"] },
    },
  });
  return result.count;
}

export function extractIdempotencyKey(req: { headers: Record<string, unknown> }): string {
  const raw = req.headers["idempotency-key"];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (typeof key !== "string" || key.trim() === "") throw new HttpError(400, "Missing or invalid Idempotency-Key header");
  if (key.length > 128) throw new HttpError(400, "Invalid Idempotency-Key header");
  return key.trim();
}

function hashLockKey(schoolId: string, userId: string, operation: string, key: string): number {
  let hash = 0;
  const str = `${schoolId}:${userId}:${operation}:${key}`;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

const TTL_MS = 24 * 60 * 60 * 1000;

export interface IdempotencyResult { status: number; body: unknown; }

export async function withIdempotency<T>(
  schoolId: string,
  userId: string,
  operation: IdempotencyOperation,
  key: string,
  requestHash: string,
  fn: (tx: Prisma.TransactionClient) => Promise<{ status: number; body: T }>,
): Promise<IdempotencyResult> {
  let expired = false;

  const result = await prisma.$transaction(async (tx): Promise<IdempotencyResult> => {
    const lockKey = hashLockKey(schoolId, userId, operation, key);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockKey})`;

    const inserted = await tx.$queryRaw<Array<{ id: string; status: string; requestHash: string; responseStatus: number | null; responseBody: unknown; expiresAt: Date }>>`
      INSERT INTO "IdempotencyKey" ("id","schoolId","userId","operation","key","requestHash","status","createdAt","expiresAt")
      VALUES (gen_random_uuid(), ${schoolId}::uuid, ${userId}::uuid, ${operation}, ${key}, ${requestHash}, 'PROCESSING', NOW(), NOW() + INTERVAL '24 hours')
      ON CONFLICT ("schoolId","userId","operation","key") DO NOTHING
      RETURNING "id","status","requestHash","responseStatus","responseBody","expiresAt"
    `;

    let row = inserted[0];
    const claimed = inserted.length > 0;
    if (!row) {
      const existing = await tx.$queryRaw<Array<{ id: string; status: string; requestHash: string; responseStatus: number | null; responseBody: unknown; expiresAt: Date }>>`
        SELECT "id","status","requestHash","responseStatus","responseBody","expiresAt"
        FROM "IdempotencyKey"
        WHERE "schoolId" = ${schoolId}::uuid AND "userId" = ${userId}::uuid AND "operation" = ${operation} AND "key" = ${key}
        FOR UPDATE
      `;
      row = existing[0];
      if (!row) throw new HttpError(500, "Idempotency record not found");
    }

    if (row.requestHash !== requestHash) throw new HttpError(409, "Idempotency key reused with different payload");

    const now = new Date();
    if (row.expiresAt <= now) {
      await tx.$executeRaw`UPDATE "IdempotencyKey" SET "status" = 'EXPIRED' WHERE "id" = ${row.id}::uuid`;
      expired = true;
      return { status: 409, body: null };
    }

    if (row.status === "COMPLETED" && row.responseStatus !== null) {
      return { status: row.responseStatus, body: row.responseBody };
    }

    if (row.status !== "PROCESSING") {
      throw new HttpError(409, "Idempotency key is not available");
    }

    if (!claimed) {
      await tx.$executeRaw`UPDATE "IdempotencyKey" SET "status" = 'PROCESSING' WHERE "id" = ${row.id}::uuid`;
    }

    const result = await fn(tx);
    await tx.$executeRaw`
      UPDATE "IdempotencyKey"
      SET "status" = 'COMPLETED', "responseStatus" = ${result.status}, "responseBody" = ${result.body as any}::jsonb
      WHERE "id" = ${row.id}::uuid
    `;
    return { status: result.status, body: result.body };
  });

  if (expired) throw new HttpError(409, "IDEMPOTENCY_KEY_EXPIRED");
  return result;
}
