# YouthBiz — Reversal Request Resubmission & History

## 1. Implemented behavior

A student may submit a new reversal request after an earlier request for the same sale or expense was rejected. Every previous request remains in the database with its original reason, requester, reviewer, decision time and rejection reason. At most one active request may exist per original transaction.

Active means `PENDING` or `APPROVED`. `REJECTED` and `EXECUTED` requests are historical and do not block a new submission.

A resubmission creates a new `ReversalRequest` row. It never edits or deletes the rejected row. Approval of a resubmission executes the reversal and marks only the new request as `EXECUTED`.

## 2. Relevant services, routes, schemas and migrations

### Services

`apps/api/src/services/reversal-request.ts`

- `createSaleReversalRequestTx`
- `createExpenseReversalRequestTx`
- `assertNoActiveRequest`
- `approveReversalRequestTx`
- `rejectReversalRequestTx`
- `listReversalRequests`
- `getReversalRequest`

`assertNoActiveRequest` is an application-level pre-check for `PENDING` or `APPROVED` requests. The partial unique indexes are the authoritative concurrency guard. A Prisma `P2002` error from those indexes is translated to `409 An active reversal request already exists for this transaction`.

### Routes

`apps/api/src/routes/reversal-requests.ts`

- `GET /api/reversal-requests?status=PENDING`
- `GET /api/reversal-requests/:id`
- `POST /api/reversal-requests/:id/approve`
- `POST /api/reversal-requests/:id/reject`

`apps/api/src/routes/sales.ts`

- `POST /api/sales/:id/reversal-requests`

`apps/api/src/routes/expenses.ts`

- `POST /api/expenses/:id/reversal-requests`

### Shared schemas

`packages/shared/src/schemas/finance.ts`

- `createReversalRequestSchema`: trims and requires a reason of 1–1024 characters.
- `rejectReversalRequestSchema`: trims and requires a rejection reason of 1–1024 characters.

### Prisma schema

`apps/api/prisma/schema.prisma`

- `ReversalRequestStatus`: `PENDING`, `APPROVED`, `REJECTED`, `EXECUTED`.
- `ReversalRequest` stores `schoolId`, `businessId`, exactly one of `saleId` or `expenseId`, `requestedById`, `reviewedById`, `reason`, `status`, `requestedAt`, `decidedAt`, `executedAt`, `rejectionReason` and `reversalExpenseId`.
- `Sale.reversalRequests` and `Expense.reversalRequests` are one-to-many relations.
- `ReversalRequest` keeps `@@unique([reversalExpenseId, schoolId])` and `@@index([schoolId, status, requestedAt])`.

### Migration

`apps/api/prisma/migrations/20261121100000_allow_reversal_request_resubmission/migration.sql`

Drops the old lifetime unique indexes:

```sql
DROP INDEX "ReversalRequest_saleId_schoolId_key";
DROP INDEX "ReversalRequest_expenseId_schoolId_key";
```

Creates partial unique indexes:

```sql
CREATE UNIQUE INDEX "ReversalRequest_active_sale_school_unique"
  ON "ReversalRequest"("saleId", "schoolId")
  WHERE "saleId" IS NOT NULL AND "status" IN ('PENDING', 'APPROVED');

CREATE UNIQUE INDEX "ReversalRequest_active_expense_school_unique"
  ON "ReversalRequest"("expenseId", "schoolId")
  WHERE "expenseId" IS NOT NULL AND "status" IN ('PENDING', 'APPROVED');
```

### Index behavior

| Index | Columns | Predicate | Purpose |
|---|---|---|---|
| `ReversalRequest_active_sale_school_unique` | `saleId`, `schoolId` | `saleId IS NOT NULL AND status IN ('PENDING','APPROVED')` | At most one active request per sale |
| `ReversalRequest_active_expense_school_unique` | `expenseId`, `schoolId` | `expenseId IS NOT NULL AND status IN ('PENDING','APPROVED')` | At most one active request per expense |
| `ReversalRequest_reversalExpenseId_schoolId_key` | `reversalExpenseId`, `schoolId` | full unique | Each reversal expense result is linked to one request |

`APPROVED` is included because approval claims a pending request as `APPROVED` inside the same transaction that executes the reversal. A concurrent submission must not create a second active request while that transaction is in progress.

`REJECTED` and `EXECUTED` rows are outside the predicates and may coexist with newer requests. This is what preserves rejection history while allowing resubmission.

## 3. Authorization and tenant isolation

- Submission routes require `STUDENT` role.
- The service verifies the student is a member of the original transaction's team.
- Sale requests require `Sale.status = COMPLETED`.
- Expense requests require an original expense with `reversalOfId = null` and `status = ACTIVE`.
- Requests are only accepted while the business is `SUSPENDED`.
- All lookups include `schoolId`.
- Sale and expense relations use composite foreign keys with `schoolId`, so a request cannot reference a transaction from another school.
- Teacher review routes require `TEACHER` role.
- `verifyTeacher` re-checks that the reviewer is an active teacher in the request's school.
- Teachers see school-wide requests; students see only requests they created.
- Student detail access returns `404` for another student's request.

## 4. Transaction and idempotency behavior

Submission runs in one Prisma transaction:

1. Load the original sale/expense and verify team membership, business status and transaction status.
2. Check for an active request.
3. Insert the new `ReversalRequest`.
4. Write a `CREATE` audit row through the same transaction client.

Approval runs in one Prisma transaction:

1. Verify the teacher.
2. Claim the request with a conditional `updateMany` from `PENDING` to `APPROVED`.
3. Execute `reverseSaleTx` or `reverseExpenseTx` with `allowSuspended: true`.
4. Update the request to `EXECUTED` with `executedAt` and, for expenses, `reversalExpenseId`.
5. Write `APPROVE` and `REVERSE` audit rows.
6. Commit or roll back all of the above together.

Rejection claims a `PENDING` request with a conditional update to `REJECTED`, records the reviewer, decision time and rejection reason, and writes a `REJECT` audit row.

Idempotency operations are defined in `apps/api/src/services/idempotency.ts`:

- `SALE_REVERSAL_REQUEST`
- `EXPENSE_REVERSAL_REQUEST`
- `REVERSAL_REQUEST_APPROVE`
- `REVERSAL_REQUEST_REJECT`

The same key with the same payload replays the original response. The same key with a different payload returns `409`. A resubmission must use a new idempotency key. Concurrent submissions with different keys are serialized by the partial unique indexes; one succeeds and the rest return `409`.

## 5. Frontend behavior

### Teacher — `apps/web/src/pages/teacher/ReversalRequests.tsx`

- Loads all school requests, not only pending requests.
- Groups requests by original sale/expense.
- Shows the latest status for each original transaction.
- Renders request history with requested time, status, student, reason, reviewer, decision time and rejection reason.
- Shows Approve/Reject actions only on the latest pending request.

### Student — `apps/web/src/pages/student/ReversalRequests.tsx`

- Shows all of the student's requests, including rejected requests and rejection reasons.
- Shows `Submit corrected request` on rejected requests and links to Transaction History, where the original completed sale/active expense remains eligible.

## 6. Test coverage

`apps/api/src/__tests__/financial-governance.test.ts` contains 19 passing tests. Resubmission-specific coverage includes:

1. **Rejection and resubmission preserve rejected history**
   - Initial request.
   - Same-key identical replay returns the same request ID.
   - Same-key different payload returns `409`.
   - Teacher rejection.
   - Resubmission creates a new request.
   - Previous rejected row is unchanged.
   - Second rejection and third resubmission.
   - Multiple rejected rows remain visible in database and API history.
   - Only one active request per original sale.
   - Approval executes the latest request.
   - Resubmission after successful reversal is rejected.

2. **Concurrent submissions with different keys create one active request**
   - Five concurrent submissions.
   - One `201`, four `409`.
   - Exactly one active request and one total request in the database.

3. **Expense resubmission after rejection**
   - Rejected expense request remains unchanged.
   - New expense request is created.
   - Exactly one active request exists.

4. **Authorization for resubmission attempts**
   - Different-team student receives `403`.
   - Cross-school student receives `404`.

Idempotency behavior is covered by `apps/api/src/__tests__/idempotency.test.ts` and `apps/api/src/__tests__/route-idempotency.test.ts` (15 tests combined).

## 7. Exact verification commands and results

`pnpm --filter api exec vitest run src/__tests__/financial-governance.test.ts`

```text
 Test Files  1 passed (1)
      Tests  19 passed (19)
   Duration  2.78s
```

`pnpm --filter api exec vitest run src/__tests__/idempotency.test.ts src/__tests__/route-idempotency.test.ts`

```text
 Test Files  2 passed (2)
      Tests  15 passed (15)
   Duration  3.63s
```

`pnpm --filter api test`

```text
 Test Files  12 passed (12)
      Tests  120 passed (120)
   Duration  25.53s
```

`pnpm typecheck`

```text
$ pnpm --filter @youthbiz/shared typecheck && pnpm --filter api typecheck
$ tsc --noEmit
$ tsc --noEmit
```

`pnpm --filter api exec prisma validate`

```text
The schema at prisma\schema.prisma is valid 🚀
```

`pnpm --filter api exec prisma migrate status`

```text
8 migrations found in prisma/migrations
Database schema is up to date!
```

`pnpm --filter api exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script`

```text
-- This is an empty migration.
```

`pnpm --filter web lint`

```text
$ eslint .
```

`pnpm --filter web exec tsc -b`

```text
(no output)
```

`pnpm --filter web build`

```text
✓ 46 modules transformed.
✓ built in 186ms
```

## 8. Known limitations and outstanding risks

- **Partial unique indexes are PostgreSQL-specific.** Prisma schema validation does not model partial indexes, so the schema-drift check is empty while the partial indexes exist only in migration SQL.
- **`APPROVED` is transient.** It is claimed inside the approval transaction and updated to `EXECUTED` before commit. Clients normally observe `PENDING`, `REJECTED` or `EXECUTED`.
- **Idempotency keys are request-scoped.** Replaying a rejected submission with the same key returns the original `201` response; it does not create a new request. A resubmission must use a new key.
- **Student resubmission starts from Transaction History.** The Reversal Requests page links there rather than duplicating original-transaction eligibility logic.
- **Audit rows are not database-immutable.** No application endpoint exposes audit update/delete, but direct database access can modify them.
- No production data was modified. Tests use the development database and clean up created records.