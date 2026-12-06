# YouthBiz — Business Suspension Concurrency and Rollback Verification

## 1. Implemented behavior

Teachers can suspend an approved business through `POST /api/teacher/businesses/:id/suspend`. Suspension:

- Requires an active teacher in the same school.
- Requires the business to be in the same school and currently `APPROVED`.
- Requires a non-empty reason.
- Updates `Business.status` to `SUSPENDED`.
- Creates a `BusinessStatusEvent` with event `SUSPENDED` and the reason.
- Writes a `SUSPEND` audit row.
- Commits the status update, status event and audit row in one transaction.

Suspension serializes with financial mutations through a PostgreSQL transaction-level advisory lock keyed by business ID. If a financial operation acquires the lock first, it completes and commits; suspension then takes effect. If suspension acquires the lock first, the waiting financial operation re-reads `SUSPENDED` and is rejected. Teacher-approved reversal execution is explicitly allowed to proceed under its existing authorization rules.

## 2. Relevant services, routes, schemas and migrations

### Services

| File | Responsibility |
|---|---|
| `apps/api/src/services/business.ts` | `suspendBusinessTx`, `suspendBusiness` |
| `apps/api/src/services/business-lock.ts` | `acquireBusinessLock` |
| `apps/api/src/services/sale.ts` | Sale creation/reversal; acquires business lock and re-reads status |
| `apps/api/src/services/expense.ts` | Expense creation/reversal; acquires business lock and re-reads status |
| `apps/api/src/services/inventory.ts` | Stock-in; acquires business lock and re-reads product/business status |
| `apps/api/src/services/reversal-request.ts` | Teacher approval; calls reversal service with `allowSuspended: true` |
| `apps/api/src/services/audit.ts` | Transactional audit rows |
| `apps/api/src/services/idempotency.ts` | Idempotency lock and replay |

### Route

`apps/api/src/routes/teacher.ts`

- `POST /api/teacher/businesses/:id/suspend`
- Router-level `requireAuth, requireRole("TEACHER")`.
- Acquires idempotency lock through `withIdempotency`.
- Acquires business advisory lock.
- Calls `suspendBusinessTx`.

### Schema

`apps/api/prisma/schema.prisma`

- `BusinessStatus` includes `SUSPENDED`.
- `BusinessEventType` includes `SUSPENDED`.
- `BusinessStatusEvent` records status history.
- `AuditLog` records the suspension audit row.

No new migration was required for suspension. The current database has 8 migrations and no schema drift.

## 3. Locking strategy

All suspension and financial mutation paths use:

```ts
// apps/api/src/services/business-lock.ts
await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${businessId})::bigint)`;
```

The lock is PostgreSQL transaction-scoped and is released on commit or rollback.

### Paths that acquire the lock

| Operation | Entry point | Lock acquisition | Authoritative status check |
|---|---|---|---|
| Suspension | `POST /api/teacher/businesses/:id/suspend` | After idempotency lock, before `suspendBusinessTx` | `suspendBusinessTx` reads business after lock |
| Sale creation | `createSaleTx` | Before `verifySaleAccess` | Re-reads business after lock |
| Expense creation | `createExpenseTx` | Before `verifyExpenseAccess` | Re-reads business after lock |
| Stock-in | `stockInTx` | After initial product lookup, before `verifyProductAccess` | Re-reads product/business after lock |
| Direct sale reversal | `reverseSaleTx` | After initial sale lookup, before full re-read | Re-reads sale + business after lock |
| Direct expense reversal | `reverseExpenseTx` | After initial expense lookup, before full re-read | Re-reads expense + business after lock |
| Teacher-approved reversal | `approveReversalRequestTx` → `reverseSaleTx` / `reverseExpenseTx` | Approval claims request, then reversal service acquires business lock | Reversal service re-reads sale/expense + business after lock |

### Idempotency lock ordering

All suspension and financial routes enter through `withIdempotency`, which acquires the idempotency advisory lock first. The business advisory lock is acquired later inside the service transaction.

Ordering:

1. Idempotency advisory lock.
2. Business advisory lock.
3. Row-level locks (inventory, sale/expense/request).

Suspension, sale creation, expense creation, stock-in, direct reversal and approved reversal all follow this order. No path acquires the business lock before the idempotency lock.

### Deadlock review

No lock-order inversion was found:

- Suspension: idempotency lock → business lock → business row.
- Sale/expense/stock-in: idempotency lock → business lock → inventory rows.
- Direct reversal: idempotency lock → business lock → sale/expense row → inventory rows.
- Approved reversal: idempotency lock → reversal request row → business lock → sale/expense row → inventory rows.

Suspension does not acquire reversal-request rows or inventory rows, so it cannot create a cycle with approved reversal. Financial operations serialize on the business lock before touching inventory.

## 4. Authorization and tenant isolation

- Suspension route requires `TEACHER` role.
- `suspendBusinessTx` re-checks that the teacher is active in the request's school.
- Business lookup uses `id_schoolId`.
- A teacher from another school receives `404`.
- A student receives `403`.
- Missing business receives `404`.
- Financial operations require student team membership.
- Audit history is teacher-only and school-scoped.

## 5. Transaction and idempotency behavior

Suspension transaction:

1. Acquire idempotency lock.
2. Acquire business lock.
3. Re-check teacher authorization.
4. Re-read business.
5. Verify `APPROVED`.
6. Conditional update to `SUSPENDED`.
7. Insert `BusinessStatusEvent`.
8. Insert `AuditLog`.
9. Commit or roll back all steps together.

Concurrent suspension attempts produce one success and conflicts for the rest. Replaying the successful idempotency key does not duplicate the status event.

## 6. Tests added

File: `apps/api/src/__tests__/business-suspension.test.ts` — 13 passing tests.

### Authorization and validation

1. Student, other-school teacher and missing-business attempts are rejected without status change.
2. Empty/whitespace reason returns `400`.
3. Suspending a `PENDING` business returns `409` and writes no status event or audit row.

### Concurrency

4. **Suspension versus sale creation**
   - Five concurrent suspension attempts plus one sale.
   - Sale accepts `201` or `403`.
   - One suspension succeeds; four conflict.
   - Final status is `SUSPENDED`.
   - Exactly one `SUSPENDED` event and one `SUSPEND` audit row.
   - Replaying the successful idempotency key does not duplicate the transition.

5. **Suspension versus expense creation**
   - Accepts `201` or `403`.
   - Verifies final status is `SUSPENDED`.
   - Expense exists only when creation returned `201`.
   - Post-suspension expense is rejected with `403`.

6. **Suspension versus stock-in**
   - Accepts `201` or `403`.
   - Verifies final status is `SUSPENDED`.
   - Inventory quantity is `10` only when stock-in returned `201`; otherwise `0`.
   - Post-suspension stock-in is rejected with `403`.

7. **Suspension versus direct sale reversal**
   - Accepts `200` or `403`.
   - If reversal won, sale is `REVERSED` and inventory restored to `10`.
   - If suspension won, sale remains `COMPLETED` and inventory remains `5`.

8. **Suspension versus direct expense reversal**
   - Accepts `200` or `403`.
   - If reversal won, expense is `REVERSED` and a reversal record exists.
   - If suspension won, expense remains `ACTIVE`.

9. **Suspension versus teacher-approved reversal execution**
   - Approval succeeds with `200` and request status `EXECUTED` regardless of lock winner.
   - Suspension succeeds with `200`.
   - Business is `SUSPENDED`, sale is `REVERSED`, inventory restored.
   - Test fixture note: normal API flow only allows request creation while a business is `SUSPENDED`, so this test inserts the `PENDING` request directly while the business is `APPROVED` to force the race. It does not introduce a new production workflow.

### Rollback

10. **Failure during `BusinessStatusEvent` creation**
    - Temporary PostgreSQL trigger raises an exception for the test business.
    - API returns a server error.
    - Business remains `APPROVED`.
    - No `SUSPENDED` event remains.
    - No `SUSPEND` audit row remains.

11. **Failure during `AuditLog` creation**
    - Temporary PostgreSQL trigger raises an exception for the test business.
    - API returns a server error.
    - Business remains `APPROVED`.
    - No `SUSPENDED` event remains.
    - No `SUSPEND` audit row remains.

The triggers are test-only database objects. They are created against the development database and removed in `finally` and `afterAll`. No production schema or migration changes were made.

## 7. Exact verification commands and results

`pnpm --filter api exec vitest run src/__tests__/business-suspension.test.ts`

```text
 Test Files  1 passed (1)
      Tests  13 passed (13)
   Duration  3.06s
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

## 8. Remaining limitations and risks

- **Race tests accept both valid serialization outcomes.** They verify that whichever side wins the business lock follows the documented rule. They do not force a specific winner because PostgreSQL scheduling determines lock acquisition order.
- **Approved-reversal race uses a direct fixture insert.** A `PENDING` request is inserted directly while the business is `APPROVED`; this state is not reachable through the normal suspension/request API, but it is required to exercise the requested concurrency scenario.
- **Rollback tests use temporary database triggers.** This is intentional fault injection for verification. The triggers are removed after each test and in `afterAll`.
- **Business advisory lock is PostgreSQL-specific.** It relies on `pg_advisory_xact_lock(hashtext(businessId)::bigint)`.
- **Audit rows are not immutable.** No application endpoint exposes audit update/delete, but direct database access can modify them.
- No production data was modified. Tests use the development database and clean up created records.