import prisma from "../lib/prisma.js";
import { cleanupExpiredIdempotencyKeys } from "../services/idempotency.js";

async function main() {
  const retentionHours = Number(process.env["IDEMPOTENCY_CLEANUP_RETENTION_HOURS"] ?? 24);
  if (!Number.isFinite(retentionHours) || retentionHours < 0) {
    throw new Error("IDEMPOTENCY_CLEANUP_RETENTION_HOURS must be a non-negative number");
  }

  const deleted = await cleanupExpiredIdempotencyKeys(retentionHours);
  console.log(`Deleted ${deleted} expired idempotency record(s).`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });