-- Align optional ReversalRequest foreign keys with Prisma's default
-- referential action for optional relations (RESTRICT).  The first
-- migration used SET NULL, which made the live schema differ from the
-- Prisma schema even though validation and migrate status passed.
ALTER TABLE "ReversalRequest" DROP CONSTRAINT "ReversalRequest_saleId_schoolId_fkey";
ALTER TABLE "ReversalRequest" DROP CONSTRAINT "ReversalRequest_expenseId_schoolId_fkey";
ALTER TABLE "ReversalRequest" DROP CONSTRAINT "ReversalRequest_reversalExpenseId_schoolId_fkey";
ALTER TABLE "ReversalRequest" DROP CONSTRAINT "ReversalRequest_reviewedById_schoolId_fkey";

ALTER TABLE "ReversalRequest" ADD CONSTRAINT "ReversalRequest_saleId_schoolId_fkey" FOREIGN KEY ("saleId", "schoolId") REFERENCES "Sale"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReversalRequest" ADD CONSTRAINT "ReversalRequest_expenseId_schoolId_fkey" FOREIGN KEY ("expenseId", "schoolId") REFERENCES "Expense"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReversalRequest" ADD CONSTRAINT "ReversalRequest_reversalExpenseId_schoolId_fkey" FOREIGN KEY ("reversalExpenseId", "schoolId") REFERENCES "Expense"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReversalRequest" ADD CONSTRAINT "ReversalRequest_reviewedById_schoolId_fkey" FOREIGN KEY ("reviewedById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;