-- CreateEnum
CREATE TYPE "ReversalRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXECUTED');

-- CreateTable
CREATE TABLE "ReversalRequest" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "saleId" UUID,
    "expenseId" UUID,
    "requestedById" UUID NOT NULL,
    "reviewedById" UUID,
    "reason" TEXT NOT NULL,
    "status" "ReversalRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "executedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "reversalExpenseId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReversalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReversalRequest_saleId_schoolId_key" ON "ReversalRequest"("saleId", "schoolId");
CREATE UNIQUE INDEX "ReversalRequest_expenseId_schoolId_key" ON "ReversalRequest"("expenseId", "schoolId");
CREATE UNIQUE INDEX "ReversalRequest_reversalExpenseId_schoolId_key" ON "ReversalRequest"("reversalExpenseId", "schoolId");
CREATE INDEX "ReversalRequest_schoolId_status_requestedAt_idx" ON "ReversalRequest"("schoolId", "status", "requestedAt");

-- Redundant composite unique indexes required by Prisma for the composite
-- foreign keys used by ReversalRequest.  The id primary key already makes
-- these unique, but Prisma needs the explicit constraints to validate the
-- relation and to generate matching client types.  They must exist before
-- the foreign keys below are created.
CREATE UNIQUE INDEX "Sale_id_schoolId_key" ON "Sale"("id", "schoolId");
CREATE UNIQUE INDEX "Expense_id_schoolId_key" ON "Expense"("id", "schoolId");

-- AddForeignKey
ALTER TABLE "ReversalRequest" ADD CONSTRAINT "ReversalRequest_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReversalRequest" ADD CONSTRAINT "ReversalRequest_businessId_schoolId_fkey" FOREIGN KEY ("businessId", "schoolId") REFERENCES "Business"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReversalRequest" ADD CONSTRAINT "ReversalRequest_saleId_schoolId_fkey" FOREIGN KEY ("saleId", "schoolId") REFERENCES "Sale"("id", "schoolId") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ReversalRequest" ADD CONSTRAINT "ReversalRequest_expenseId_schoolId_fkey" FOREIGN KEY ("expenseId", "schoolId") REFERENCES "Expense"("id", "schoolId") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ReversalRequest" ADD CONSTRAINT "ReversalRequest_reversalExpenseId_schoolId_fkey" FOREIGN KEY ("reversalExpenseId", "schoolId") REFERENCES "Expense"("id", "schoolId") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ReversalRequest" ADD CONSTRAINT "ReversalRequest_requestedById_schoolId_fkey" FOREIGN KEY ("requestedById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReversalRequest" ADD CONSTRAINT "ReversalRequest_reviewedById_schoolId_fkey" FOREIGN KEY ("reviewedById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE SET NULL ON UPDATE CASCADE;

-- ReversalRequest invariants that Prisma cannot express in schema.prisma.
-- Exactly one original transaction must be referenced.
ALTER TABLE "ReversalRequest"
  ADD CONSTRAINT "ReversalRequest_exactly_one_original"
    CHECK (num_nonnulls("saleId", "expenseId") = 1);

-- Non-empty reason and rejection reason.
ALTER TABLE "ReversalRequest"
  ADD CONSTRAINT "ReversalRequest_reason_non_empty"
    CHECK (length(btrim("reason")) > 0);

ALTER TABLE "ReversalRequest"
  ADD CONSTRAINT "ReversalRequest_rejection_reason_non_empty_when_present"
    CHECK ("rejectionReason" IS NULL OR length(btrim("rejectionReason")) > 0);

-- Status/timestamp/actor consistency.
ALTER TABLE "ReversalRequest"
  ADD CONSTRAINT "ReversalRequest_status_consistency"
    CHECK (
      ("status" = 'PENDING' AND "reviewedById" IS NULL AND "decidedAt" IS NULL AND "executedAt" IS NULL AND "rejectionReason" IS NULL)
      OR ("status" = 'APPROVED' AND "reviewedById" IS NOT NULL AND "decidedAt" IS NOT NULL AND "executedAt" IS NULL AND "rejectionReason" IS NULL)
      OR ("status" = 'REJECTED' AND "reviewedById" IS NOT NULL AND "decidedAt" IS NOT NULL AND "executedAt" IS NULL AND "rejectionReason" IS NOT NULL)
      OR ("status" = 'EXECUTED' AND "reviewedById" IS NOT NULL AND "decidedAt" IS NOT NULL AND "executedAt" IS NOT NULL AND "rejectionReason" IS NULL)
    );

-- A reversal expense result may only be linked to an expense request, and
-- only once the request has completed execution.
ALTER TABLE "ReversalRequest"
  ADD CONSTRAINT "ReversalRequest_expense_result_consistency"
    CHECK ("reversalExpenseId" IS NULL OR ("expenseId" IS NOT NULL AND "status" = 'EXECUTED'));