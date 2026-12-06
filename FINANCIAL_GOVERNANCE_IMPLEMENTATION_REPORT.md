# YouthBiz Financial Governance & Audit — Implementation Report

## 1. Implemented behavior

YouthBiz now has a financial governance layer covering:

- Transactional audit logging for business, product, inventory, sale, expense and reversal-request mutations.
- Direct reversal authorization for students in the same team.
- Suspended-business restrictions for new sales, expenses, stock-ins and direct reversals.
- Teacher-approved reversal requests for suspended businesses.
- Teacher-controlled business suspension with status history and audit records.
- School-scoped audit history for teachers.
- Idempotency protection for financial mutations, reversals, reversal requests and suspension.

## 2. Relevant services, routes, schemas and migrations

### Services

| File | Responsibility |
|---|---|
| `apps/api/src/services/audit.ts` | `writeAuditTx`, `getBusinessAuditLogs` |
| `apps/api/src/services/business.ts` | Business submit/approve/reject/suspend, status events, audit rows |
| `apps/api/src/services/business-lock.ts` | PostgreSQL transaction advisory lock keyed by business ID |
| `apps/api/src/services/product.ts` | Product create/update and audit rows |
| `apps/api/src/services/inventory.ts` | Stock-in, inventory balance and movement, audit rows |
| `apps/api/src/services/sale.ts` | Sale creation/reversal, inventory movements, audit rows |
| `apps/api/src/services/expense.ts` | Expense creation/reversal, reversal expense, audit rows |
| `apps/api/src/services/reversal-request.ts` | Request submission, approval, rejection, history |
| `apps/api/src/services/idempotency.ts` | Idempotency-key storage, locking and replay |
| `apps/api/src/services/financial.ts` | Summary and transaction history; reversed records excluded |

### Routes

| Endpoint | Purpose |
|---|---|
| `POST /api/businesses` | Student submits a business |
| `POST /api/businesses/:id/approve` | Teacher approves a business |
| `POST /api/businesses/:id/reject` | Teacher rejects a business |
| `POST /api/teacher/businesses/:id/suspend` | Teacher suspends an approved business |
| `GET /api/teacher/businesses/:id/audit-logs` | Teacher school-scoped audit history |
| `POST /api/businesses/:id/products` | Student creates a product |
| `PATCH /api/products/:id` | Student updates a product |
| `POST /api/products/:id/stock-in` | Student records stock-in |
| `POST /api/businesses/:id/sales` | Student records a sale |
| `POST /api/sales/:id/reverse` | Student directly reverses a sale |
| `POST /api/businesses/:id/expenses` | Student records an expense |
| `POST /api/expenses/:id/reverse` | Student directly reverses an expense |
| `POST /api/sales/:id/reversal-requests` | Student requests sale reversal |
| `POST /api/expenses/:id/reversal-requests` | Student requests expense reversal |
| `GET /api/reversal-requests` | Role-scoped request list |
| `GET /api/reversal-requests/:id` | Role-scoped request detail |
| `POST /api/reversal-requests/:id/approve` | Teacher approves and executes |
| `POST /api/reversal-requests/:id/reject` | Teacher rejects with reason |

### Shared schemas

`packages/shared/src/schemas/finance.ts`

- `createSaleSchema`
- `reverseSaleSchema`
- `createExpenseSchema`
- `reverseExpenseSchema`
- `createReversalRequestSchema`
- `rejectReversalRequestSchema`
- `summaryQuerySchema`
- `transactionQuerySchema`

`packages/shared/src/schemas/business.ts`

- `suspendBusinessSchema` for the teacher suspension reason.

### Prisma schema and migrations

`apps/api/prisma/schema.prisma` defines:

- `BusinessStatus`: `PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED`.
- `BusinessEventType`: includes `SUSPENDED`.
- `AuditLog` with school, actor, action, entity type/id, JSON metadata and timestamps.
- `ReversalRequest` with status lifecycle and original-transaction links.
- Composite unique indexes required for school-scoped foreign keys.
- Indexes for audit history and reversal-request history.

Migrations:

- `20261121091500_add_reversal_requests`
- `20261121091600_align_reversal_request_fk_actions`
- `20261121100000_allow_reversal_request_resubmission`

The current database has 8 migrations and no schema drift.

## 3. Audit coverage

| Domain | Event | Action / Entity |
|---|---|---|
| Business | Submitted | `CREATE` / `BUSINESS` |
| Business | Approved | `APPROVE` / `BUSINESS` |
| Business | Rejected | `REJECT` / `BUSINESS` |
| Business | Suspended | `SUSPEND` / `BUSINESS` |
| Product | Created | `CREATE` / `PRODUCT` |
| Product | Updated | `UPDATE` / `PRODUCT` |
| Inventory | Stock-in completed | `CREATE` / `INVENTORY_MOVEMENT` |
| Sales | Sale created | `CREATE` / `SALE` |
| Sales | Sale reversal executed | `REVERSE` / `SALE` |
| Expenses | Expense created | `CREATE` / `EXPENSE` |
| Expenses | Expense reversal executed | `REVERSE` / `EXPENSE` |
| Reversal requests | Request submitted | `CREATE` / `REVERSAL_REQUEST` |
| Reversal requests | Request approved | `APPROVE` / `REVERSAL_REQUEST` |
| Reversal requests | Request rejected | `REJECT` / `REVERSAL_REQUEST` |
| Reversal requests | Approved reversal executed | `REVERSE` / `REVERSAL_REQUEST` |

`writeAuditTx` writes through the caller's Prisma transaction client. If the financial operation rolls back, its success audit row rolls back. Failed sale/expense attempts do not create success audit rows.

Audit metadata contains identifiers and financial fields such as `businessId`, original/reversal IDs, amounts, status and changed fields. It does not contain passwords, JWTs, invitation tokens or full request bodies.

Audit rows are not database-immutable. The application exposes no audit update/delete endpoint, but direct database access can modify them.

## 4. Authorization and tenant isolation

- All routes require authentication.
- Role checks use `requireRole("TEACHER")` or `requireRole("STUDENT")`.
- Teacher service methods re-check that the actor is an active teacher in the request's school.
- Student service methods re-check team membership for the business.
- Every database lookup includes `schoolId`.
- Composite foreign keys include `schoolId`, preventing cross-school references.
- Teachers can view any business in their school.
- Students can view only businesses for teams they belong to.
- Students can list only their own reversal requests.
- Students cannot read another student's reversal request; the API returns `404`.
- Teachers from another school receive `404` for a business or request they cannot access.
- Students receive `403` when attempting teacher-only actions.

## 5. Reversal authorization

### Active businesses

- Direct reversal is available to students in the business's team.
- Authorization is enforced in `reverseSaleTx` and `reverseExpenseTx`, not only in the UI.
- Sale reversal records `Sale.reversedById`.
- Expense reversal creates a separate reversal `Expense` row with `reversalOfId` and `createdById`.
- Original records are preserved.
- Duplicate reversals are prevented by conditional status updates.

### Suspended businesses

- Direct student reversal is rejected.
- Students may submit a reversal request for a completed sale or active expense.
- Execution occurs only through teacher approval.
- Teacher-approved execution passes `allowSuspended: true` to the reversal service.

## 6. Suspended-business restrictions

For `SUSPENDED` businesses:

- Sale creation is rejected in `createSaleTx`.
- Expense creation is rejected in `createExpenseTx`.
- Stock-in is rejected in `stockInTx`.
- Product creation is rejected in `createProduct`.
- Direct sale/expense reversal is rejected.
- Read access remains available so historical sales and expenses are not hidden.

Existing transactions, inventory balances and financial history are not deleted or altered merely because the business is suspended.

## 7. Suspension workflow

`POST /api/teacher/businesses/:id/suspend` requires:

- Authenticated teacher.
- Active teacher in the same school.
- Business in the same school.
- Business status `APPROVED`.
- Non-empty suspension reason.

The route acquires the idempotency lock, then the business advisory lock, then calls `suspendBusinessTx`. The transaction:

1. Re-checks teacher authorization.
2. Re-reads the business.
3. Verifies status is `APPROVED`.
4. Conditionally updates status to `SUSPENDED`.
5. Creates a `BusinessStatusEvent` with event `SUSPENDED` and the reason.
6. Writes a `SUSPEND` audit row.
7. Commits or rolls back all of the above together.

Concurrent suspension attempts produce one success and conflicts for the rest. Replaying the successful idempotency key does not duplicate the status event.

## 8. Transaction and idempotency behavior

Financial mutations run inside Prisma transactions. Audit rows share the same transaction client.

Idempotency operations:

- `SALE_CREATE`
- `EXPENSE_CREATE`
- `STOCK_IN`
- `SALE_REVERSE`
- `EXPENSE_REVERSE`
- `SALE_REVERSAL_REQUEST`
- `EXPENSE_REVERSAL_REQUEST`
- `REVERSAL_REQUEST_APPROVE`
- `REVERSAL_REQUEST_REJECT`
- `BUSINESS_SUSPEND`

`withIdempotency` acquires a PostgreSQL advisory lock keyed by school, user, operation and key. It stores `PROCESSING`, `COMPLETED` or `EXPIRED` records with a request hash and response body. Same key plus same payload replays the response; same key plus different payload returns `409`.

Business suspension and financial mutations then acquire the business advisory lock in a consistent order:

1. Idempotency advisory lock.
2. Business advisory lock.
3. Row-level locks.

## 9. Database constraints and indexes

- `Business` has a unique constraint on `teamId`, enforcing one business per team.
- `Business` has indexes on `(schoolId, status)` and `teamId`.
- `BusinessStatusEvent` has an index on `(schoolId, businessId, createdAt)`.
- `AuditLog` has indexes on `(schoolId, createdAt)`, `(entityType, entityId)` and `actorId`.
- `ReversalRequest` has partial unique indexes for active sale/expense requests.
- `ReversalRequest` has a unique constraint on `(reversalExpenseId, schoolId)`.
- `Sale` and `Expense` have composite unique indexes required by school-scoped foreign keys.

## 10. Test coverage

### `apps/api/src/__tests__/financial-governance.test.ts` — 19 tests

Covers:

- Transactional audit records for business approval/rejection, product create/update, stock-in, sale creation and expense creation.
- Failed sale does not create a success audit record.
- Same-team student can reverse a sale and an expense.
- Different-team student cannot reverse.
- Cross-school reversal is blocked.
- Suspended businesses reject new sales, expenses and stock-ins.
- Suspended-business history remains accessible.
- Direct student reversal of a suspended-business transaction is rejected.
- Reversal request requires a reason.
- Request submission does not alter inventory balances or transaction status.
- Teacher approval executes atomically and records requester/teacher.
- Duplicate approval cannot execute twice.
- Teacher rejection requires a reason and prevents later execution.
- Rejection and resubmission preserve rejected history.
- Concurrent submissions create one active request.
- Concurrent approvals produce exactly one execution.
- Failed execution leaves the request `PENDING` and does not create reversal inventory movements.
- Audit history is school-scoped and teacher-only.

### `apps/api/src/__tests__/business-suspension.test.ts` — 13 tests

Covers authorization, validation, status transitions, financial restrictions, concurrency races and rollback. See `BUSINESS_SUSPENSION_HARDENING_REPORT.md`.

### Idempotency tests — 15 tests

`apps/api/src/__tests__/idempotency.test.ts` and `apps/api/src/__tests__/route-idempotency.test.ts` cover replay, payload conflicts, processing conflicts, expiry and route integration.

## 11. Exact verification commands and results

`pnpm --filter api test`

```text
 Test Files  12 passed (12)
      Tests  120 passed (120)
   Duration  25.53s
```

`pnpm --filter api exec vitest run src/__tests__/financial-governance.test.ts`

```text
 Test Files  1 passed (1)
      Tests  19 passed (19)
   Duration  2.78s
```

`pnpm --filter api exec vitest run src/__tests__/business-suspension.test.ts`

```text
 Test Files  1 passed (1)
      Tests  13 passed (13)
   Duration  3.06s
```

`pnpm --filter api exec vitest run src/__tests__/idempotency.test.ts src/__tests__/route-idempotency.test.ts`

```text
 Test Files  2 passed (2)
      Tests  15 passed (15)
   Duration  3.63s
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

## 12. Remaining limitations and risks

- **Partial unique indexes are PostgreSQL-specific.** Prisma schema validation does not model them; they exist in migration SQL.
- **`APPROVED` is transient.** The approval transaction claims a pending request as `APPROVED`, executes the reversal, then persists `EXECUTED`.
- **Audit logs are not immutable.** No application endpoint exposes update/delete, but direct database access can modify them.
- **Product create/update audits are transactional but not idempotency-protected.** This is outside the financial mutation idempotency scope.
- **Business advisory locking is PostgreSQL-specific.** It relies on `pg_advisory_xact_lock(hashtext(businessId)::bigint)`.
- **Suspension tests use temporary database triggers for fault injection.** The triggers are removed after each test and in `afterAll`.
- **Approved-reversal race test uses a direct fixture insert.** A `PENDING` request is inserted directly while the business is `APPROVED` to force the requested race; this is not a normal production workflow.
- No production data was modified. Tests use the development database and clean up created records.