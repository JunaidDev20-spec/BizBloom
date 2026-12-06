import type { Prisma } from "@prisma/client";

/**
 * Serialize business lifecycle changes with financial mutations.
 *
 * Suspension and financial operations acquire the same PostgreSQL
 * transaction-level advisory lock keyed by business ID.  The lock is held
 * until the enclosing transaction commits or rolls back.
 *
 * Ordering guarantees:
 * - If a financial transaction acquires the lock first, it checks the
 *   business status and commits before suspension can take effect.
 * - If suspension acquires the lock first, it commits SUSPENDED before the
 *   financial transaction can check status, so the financial operation is
 *   rejected.
 */
export async function acquireBusinessLock(tx: Prisma.TransactionClient, businessId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${businessId})::bigint)`;
}