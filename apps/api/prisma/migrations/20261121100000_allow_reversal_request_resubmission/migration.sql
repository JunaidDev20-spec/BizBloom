-- Allow resubmission after rejection while keeping at most one active
-- request per original transaction.  The previous lifetime unique indexes
-- prevented any second request, including a corrected resubmission.
DROP INDEX "ReversalRequest_saleId_schoolId_key";
DROP INDEX "ReversalRequest_expenseId_schoolId_key";

-- PENDING and APPROVED are active.  APPROVED is included because approval
-- claims the request inside the same transaction that executes the reversal;
-- a concurrent submission must not be able to create a second active request
-- while that transaction is in progress.
CREATE UNIQUE INDEX "ReversalRequest_active_sale_school_unique"
  ON "ReversalRequest"("saleId", "schoolId")
  WHERE "saleId" IS NOT NULL AND "status" IN ('PENDING', 'APPROVED');

CREATE UNIQUE INDEX "ReversalRequest_active_expense_school_unique"
  ON "ReversalRequest"("expenseId", "schoolId")
  WHERE "expenseId" IS NOT NULL AND "status" IN ('PENDING', 'APPROVED');