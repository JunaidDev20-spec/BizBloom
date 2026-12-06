# YouthBiz — Teacher-Controlled Business Suspension Lifecycle

## 1. Repository findings

### Existing status transitions

Business lifecycle transitions were already implemented in `apps/api/src/services/business.ts`:

- `createBusiness` sets `PENDING`, writes a `SUBMITTED` `BusinessStatusEvent`, and writes an audit row.
- `approveBusiness` moves `PENDING → APPROVED`, writes an `APPROVED` status event and audit row.
- `rejectBusiness` moves `PENDING → REJECTED`, writes a `REJECTED` status event and audit row.

There was no `APPROVED → SUSPENDED` transition endpoint or service.

### BusinessStatusEvent

`BusinessStatusEvent` already records:

- `schoolId`
- `businessId`
- `event`
- `note`
- `createdById`
- `createdAt`

The actor is stored in `createdById`, and the suspension reason can be stored in `note`. No new lifecycle-history model was needed.

### Audit logging

The existing transaction-aware `writeAuditTx` helper was reused. It writes through the caller's Prisma transaction client.

### Teacher authorization

Teacher routes use `requireAuth` and `requireRole("TEACHER")`. School isolation is enforced by using `req.user!.schoolId` in every service query. The new suspension service additionally verifies that the actor is an active `TEACHER` in the same school.

### Financial status checks

Sale creation, expense creation and stock-in already checked `business.status === "APPROVED"` inside their Prisma transactions. However, there was no shared lock between those checks and a status transition, so a suspension could race with a financial operation.

### Status constraints

The existing schema and migration constraints permit `APPROVED → SUSPENDED`. No schema change was required.

### Idempotency

The existing `withIdempotency` infrastructure uses a PostgreSQL transaction-level advisory lock and an `IdempotencyKey` row. It was extended with a `BUSINESS_SUSPEND` operation.

---

## 2. Schema and migration changes

No Prisma schema or migration changes were required.

The existing enums already contain:

```prisma
enum BusinessStatus {
  PENDING
  APPROVED
  REJECTED
  SUSPENDED
}

enum BusinessEventType {
  SUBMITTED
  APPROVED
  REJECTED
  SUSPENDED
  REACTIVATED
}
```

No reactivation behavior was implemented.

---

## 3. New service and route

### Shared schema

`packages/shared/src/schemas/business.ts`

Added:

```ts
export const suspendBusinessSchema = z.object({
  reason: z.string().trim().min(1, "A suspension reason is required").max(1024),
});
```

### Service

`apps/api/src/services/business.ts`

Added:

- `suspendBusinessTx(tx, schoolId, businessId, teacherId, reason)`
- `suspendBusiness(schoolId, businessId, teacherId, reason)`

`suspendBusinessTx`:

1. Requires a non-blank reason.
2. Verifies the actor is an active teacher in the same school.
3. Loads the business with `id_schoolId`.
4. Rejects businesses not in `APPROVED` status with `409`.
5. Claims the transition with a conditional `updateMany` from `APPROVED` to `SUSPENDED`.
6. Creates a `BusinessStatusEvent` with `event: "SUSPENDED"`, `note: reason`, `createdById: teacherId`.
7. Writes an audit row with `action: "SUSPEND"`, previous/new status and reason.
8. Returns the updated business.

### Business-level lock

`apps/api/src/services/business-lock.ts`

Added:

```ts
export async function acquireBusinessLock(
  tx: Prisma.TransactionClient,
  businessId: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${businessId})::bigint)`;
}
```

The lock is transaction-scoped and is released on commit or rollback.

### Route

`apps/api/src/routes/teacher.ts`

Added:

```http
POST /api/teacher/businesses/:id/suspend
```

Route behavior:

- Teacher-only (`requireRole("TEACHER")` on the router).
- Requires `Idempotency-Key`.
- Validates `{ reason }` with `suspendBusinessSchema`.
- Uses `BUSINESS_SUSPEND` idempotency operation.
- Acquires the business advisory lock inside the idempotency transaction.
- Calls `suspendBusinessTx`.
- Returns the updated business.

A repeated identical request with the same idempotency key replays the original response without creating another status event or audit row.

---

## 4. Authorization implementation

- Authentication is required by the teacher router.
- Teacher role is required by `requireRole("TEACHER")`.
- The service checks `user.id = teacherId`, `user.schoolId = schoolId`, `role = TEACHER`, `status = ACTIVE`.
- Business lookup is scoped by `(id, schoolId)`.
- Students receive `403` from the route.
- A teacher from another school receives `404` because the business is not in their school.
- A random/unauthorized business ID receives `404`.

---

## 5. Transaction and locking strategy

Suspension writes three things atomically:

1. `Business.status = "SUSPENDED"`
2. `BusinessStatusEvent` (`SUSPENDED`)
3. `AuditLog` (`SUSPEND`)

All three use the same Prisma transaction.

### Serialization with financial mutations

The following financial transaction paths now acquire the same business advisory lock before checking business status:

- Sale creation — `createSaleTx`
- Expense creation — `createExpenseTx`
- Stock-in — `stockInTx`
- Direct sale reversal — `reverseSaleTx`
- Direct expense reversal — `reverseExpenseTx`

Suspension acquires the same lock in the teacher route before calling `suspendBusinessTx`.

This establishes the following ordering:

- If a financial transaction acquires the lock first, it checks `APPROVED`, performs its mutation, and commits. Suspension then waits and sets `SUSPENDED`.
- If suspension acquires the lock first, it commits `SUSPENDED`. A waiting financial transaction then reads `SUSPENDED` and is rejected.

Direct reversal paths perform an initial lookup to obtain `businessId`, acquire the lock, then re-read the sale/expense and business status. This prevents a reversal from slipping through after suspension.

Teacher-approved reversal execution still works on a suspended business: `reverseSaleTx` and `reverseExpenseTx` are called with `allowSuspended: true`, but they still acquire the business lock and re-read status under it.

The existing idempotency advisory lock is unchanged.

---

## 6. Audit event details

Successful suspension writes:

```json
{
  "action": "SUSPEND",
  "entityType": "BUSINESS",
  "entityId": "<businessId>",
  "metadata": {
    "event": "SUSPENDED",
    "businessId": "<businessId>",
    "previousStatus": "APPROVED",
    "newStatus": "SUSPENDED",
    "reason": "<teacher-provided reason>",
    "suspendedAt": "<timestamp>"
  }
}
```

The actor is stored in `AuditLog.actorId` as the teacher ID. The `BusinessStatusEvent` stores the same teacher in `createdById` and the reason in `note`.

If the status update, status event or audit write fails, the entire transaction rolls back.

---

## 7. Frontend changes

### Teacher business detail

`apps/web/src/pages/teacher/BusinessDetail.tsx`

- Shows a `Suspend Business` action only when the business is `APPROVED`.
- Opens an inline confirmation card with a mandatory reason textarea.
- Calls `POST /api/teacher/businesses/:id/suspend` with an idempotency key.
- Shows success/error feedback.
- Updates the displayed status and refreshes the active tab.
- For suspended businesses:
  - Hides the suspension action.
  - Shows a suspended notice.
  - Displays the latest suspension reason and timestamp from `statusEvents`.
  - Keeps all historical financial tabs and the audit log accessible.
  - Reversal-request review remains available through the existing teacher page.

### Student interface

The existing student suspended-business notices remain in place:

- Student dashboard shows a suspended notice and a link to Transaction History.
- Student Transaction History shows a suspended banner explaining that new sales, expenses and stock-ins are blocked while history and reversal requests remain available.

No student suspension action is exposed.

---

## 8. Test coverage

`apps/api/src/__tests__/business-suspension.test.ts`

New tests:

1. **Authorization**
   - Student receives `403`.
   - Teacher from another school receives `404`.
   - Random business ID receives `404`.
   - Business remains `APPROVED` after failed authorization attempts.

2. **Validation**
   - Blank reason receives `400`.
   - Pending business cannot be suspended; receives `409`.
   - Pending business remains `PENDING`.
   - No `SUSPENDED` status event or `SUSPEND` audit row is created.

3. **Concurrent suspension and financial race**
   - Five concurrent suspension attempts and one sale creation.
   - Exactly one suspension succeeds; four receive `409`.
   - Sale either succeeds before suspension (`201`) or is rejected by suspension (`403`).
   - Business ends `SUSPENDED`.
   - Exactly one `SUSPENDED` status event and one `SUSPEND` audit row exist.
   - Status event actor and note match the teacher and reason.
   - Replaying the successful idempotency key returns `200` and does not duplicate the transition.
   - A different key for the already-suspended business returns `409`.

4. **Financial restrictions and history**
   - New sale, expense and stock-in are rejected with `403`.
   - Existing sales and expenses remain accessible.
   - Direct student reversal is rejected with `403`.
   - Student reversal request is accepted.
   - Teacher approval executes the reversal.
   - Sale becomes `REVERSED` and inventory is restored.

5. **Post-suspension financial rejection**
   - A sale attempted after suspension is rejected with `403`.

All assertions inspect database records and inventory balances, not only HTTP responses.

---

## 9. Exact commands and results

`pnpm --filter api exec vitest run src/__tests__/business-suspension.test.ts`

```text
 Test Files  1 passed (1)
      Tests  6 passed (6)
   Duration  2.79s
```

`pnpm --filter api test`

```text
 Test Files  12 passed (12)
      Tests  113 passed (113)
   Duration  27.69s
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

`pnpm --filter web build`

```text
✓ 44 modules transformed.
✓ built in 201ms
```

`pnpm --filter web lint`

The command still fails with 15 pre-existing lint errors. The modified `BusinessDetail.tsx` has two pre-existing errors in the same file:

- `no-empty` on an existing empty catch block.
- `react-hooks/set-state-in-effect` on the existing tab-loading effect.

No new lint rule categories were introduced by the suspension changes.

Remaining full-project lint failures are the same pre-existing `react-hooks/set-state-in-effect`, `react-refresh/only-export-components` and `no-empty` issues in existing auth/dashboard/cohort/business pages.

---

## 10. Remaining limitations

- **No reactivation.** Only `APPROVED → SUSPENDED` is implemented. A suspended business cannot be reactivated through this workstream.
- **Business advisory lock is PostgreSQL-specific.** It uses `pg_advisory_xact_lock(hashtext(businessId)::bigint)`. The lock is transaction-scoped and does not replace database constraints.
- **Suspension reason is stored in `BusinessStatusEvent.note` and audit metadata.** There is no separate structured reason column.
- **Audit rows are not immutable.** The application exposes no audit update/delete endpoint, but direct database access can modify them.
- **Product creation/update is not part of the suspension lock scope.** The approved financial restrictions cover sales, expenses and stock-ins; product records are not financial mutations.
- **Frontend lint still fails** for pre-existing reasons unrelated to this change.
- No production data was modified. Tests use the development database and clean up created records.