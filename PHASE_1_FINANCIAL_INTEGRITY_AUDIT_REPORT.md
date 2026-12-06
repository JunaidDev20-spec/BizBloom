# Phase 1 Financial Integrity Audit Report

Date: 2026-11-21

## Executive Summary

Phase 1 audited the YouthBiz financial subsystem for correctness, concurrency safety, idempotency, authorization, suspension enforcement, reversal governance, and database-level financial invariants.

The audit found and fixed five material issues:

1. JWTs remained valid after a user was suspended or removed.
2. Idempotency keys were scoped only by user, operation, and key, not by target object.
3. Expired idempotency rows could not transition to `EXPIRED` because the status update was rolled back by the thrown error.
4. Stale `PROCESSING` idempotency rows could block retries indefinitely.
5. Concurrent business approve/reject requests could both pass the pre-check and create duplicate status events or audit records.

The audit also added monetary upper-bound validation and PostgreSQL INTEGER overflow checks for sale, expense, stock-in, and reversal paths.

All API tests pass: **13 files, 127 tests**. Typecheck, web lint, web typecheck, web build, Prisma validation, migration status, and schema drift checks pass.

No production data was modified. No schema or migration changes were required for these fixes.

## Scope

Audited areas:

- Sale creation, COGS calculation, inventory movement, and sale reversal.
- Expense creation and reversal.
- Stock-in and moving weighted-average inventory costing.
- Financial summary and transaction history.
- Reversal request submission, approval, rejection, and resubmission.
- Business approval, rejection, and suspension.
- Idempotency wrapper and route-level request hashing.
- JWT authentication and role enforcement.
- PostgreSQL constraints, partial unique indexes, and school-scoped foreign keys.
- Frontend transaction, reversal, product, dashboard, and auth recovery flows.

## Verification Baseline

Commands run:

- `pnpm --filter api test`
  - Result: 13 files, 127 tests passed.
- `pnpm typecheck`
  - Result: shared and API `tsc --noEmit` passed.
- `pnpm --filter web lint`
  - Result: `eslint .` passed.
- `pnpm --filter web exec tsc -b`
  - Result: passed.
- `pnpm --filter web build`
  - Result: 46 modules transformed; production build succeeded.
- `pnpm --filter api exec prisma validate`
  - Result: schema valid.
- `pnpm --filter api exec prisma migrate status`
  - Result: 8 migrations; database up to date.
- `pnpm --filter api exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script`
  - Result: empty migration; no drift.

PostgreSQL verification:

- `PostgreSQL 18.7 on x86_64-windows`
- Database: `youthbiz`
- Partial unique indexes present:
  - `ReversalRequest_active_sale_school_unique`
  - `ReversalRequest_active_expense_school_unique`
- Financial constraints present:
  - `ReversalRequest_exactly_one_original`
  - `Sale_totalPaise_non_negative`
  - `Expense_amountPaise_positive`
  - `InventoryBalance_quantityOnHand_non_negative`
  - `InventoryBalance_inventoryValuePaise_non_negative`
  - `InventoryBalance_averageUnitCostPaise_non_negative`
  - `InventoryBalance_zero_state_consistency`
  - `InventoryBalance_average_cost_rounding_policy`
  - `SaleItem_cogsPaise_equals_qty_times_cost_plus_adjustment`
  - `SaleItem_costAdjustmentPaise_non_negative`
  - `InventoryMovement_quantity_positive`

## Findings and Fixes

### 1. Suspended or removed users retained JWT access

Finding:

- `requireAuth` only verified the JWT signature and payload.
- A token issued before suspension remained usable until expiry.
- A removed user's token also remained usable.

Fix:

- `requireAuth` now loads the user by `(id, schoolId)` from the token.
- Missing users and users whose status is not `ACTIVE` receive `401`.
- The role is refreshed from the database, so stale token roles are not authoritative.
- Database errors are passed to the normal Express error handler instead of being reported as authentication failures.

Files:

- `apps/api/src/middleware/auth.ts`

Tests:

- `apps/api/src/__tests__/auth.test.ts`
  - Suspended token is rejected after login.

### 2. Idempotency request hash did not include the target object

Finding:

- Sale create, expense create, stock-in, and business suspension hashed only the request body.
- The same key could be reused against a different business or product and replay the original response.

Fix:

- Sale create hashes `{ businessId, ...body }`.
- Expense create hashes `{ businessId, ...body }`.
- Stock-in hashes `{ productId, ...body }`.
- Business suspension hashes `{ businessId, ...body }`.
- Sale/expense reversal and reversal-request routes already included the relevant object ID.

Files:

- `apps/api/src/routes/businesses.ts`
- `apps/api/src/routes/products.ts`
- `apps/api/src/routes/teacher.ts`

Tests:

- `apps/api/src/__tests__/idempotency.test.ts`
  - Same key on a different product returns `409`.

### 3. Expired idempotency status update was rolled back

Finding:

- The idempotency wrapper updated the row to `EXPIRED` and then threw inside the same transaction.
- The throw rolled back the status update, leaving the row `COMPLETED` or `PROCESSING`.

Fix:

- The transaction commits the `EXPIRED` status and returns a sentinel result.
- The wrapper throws `IDEMPOTENCY_KEY_EXPIRED` after the transaction commits.

Files:

- `apps/api/src/services/idempotency.ts`

Tests:

- `apps/api/src/__tests__/idempotency.test.ts`
  - Expired key returns `409` and the row is `EXPIRED`.

### 4. Stale PROCESSING idempotency rows blocked retries

Finding:

- A legacy or interrupted `PROCESSING` row returned `409` forever.
- Because the row is claimed under a PostgreSQL advisory transaction lock, an existing `PROCESSING` row cannot belong to an active transaction once the lock is acquired.

Fix:

- A `PROCESSING` row found after acquiring the advisory lock is reclaimed and executed.
- If the original transaction is still active, the advisory lock serializes the request until the original transaction commits or rolls back.

Files:

- `apps/api/src/services/idempotency.ts`

Tests:

- `apps/api/src/__tests__/idempotency.test.ts`
  - Stale `PROCESSING` row is reclaimed and completes.

### 5. Concurrent approve/reject could duplicate business status events

Finding:

- `approveBusiness` and `rejectBusiness` read the business, checked `PENDING`, then updated by `id` only.
- Two concurrent requests could both pass the check and both create status events and audit records.

Fix:

- Both services now use conditional `updateMany` with `status: "PENDING"`.
- A zero-row claim returns `404` if the business is missing or `409` if the status changed.
- Status event and audit write only after a successful claim.

Files:

- `apps/api/src/services/business.ts`

Tests:

- `apps/api/src/__tests__/financial-integrity.test.ts`
  - Concurrent approve and reject produce one `200`, one `409`, one status event, and one audit record.

### 6. Monetary inputs could overflow PostgreSQL INTEGER columns

Finding:

- Shared schemas allowed arbitrarily large monetary values.
- Sale totals, inventory values, and reversal restorations could exceed PostgreSQL `INTEGER` range and surface as `500` errors.

Fix:

- Added upper bounds in shared schemas:
  - Sale unit price: `2_000_000_000` paise.
  - Expense amount: `2_000_000_000` paise.
  - Stock-in unit cost: `2_000_000_000` paise.
  - Quantity: `1_000_000`.
- Added service checks for:
  - Sale item revenue.
  - Sale total.
  - Inventory quantity and value after stock-in.
  - Inventory quantity and value after sale reversal.

Files:

- `packages/shared/src/schemas/finance.ts`
- `packages/shared/src/schemas/inventory.ts`
- `apps/api/src/services/sale.ts`
- `apps/api/src/services/inventory.ts`

Tests:

- `apps/api/src/__tests__/financial-integrity.test.ts`
  - Oversized expense, sale price, and stock-in cost return `400`.

## Accounting Verification

Added an isolated financial integrity scenario that independently calculates expected values:

- Stock in 7 units at 1001 paise and 3 units at 1002 paise.
  - Quantity: 10.
  - Inventory value: 10013 paise.
  - Average cost: 1001 paise.
- Sell all 10 units at 2000 paise.
  - Revenue: 20000 paise.
  - COGS: 10013 paise.
  - Cost adjustment: 3 paise.
  - Gross profit: 9987 paise.
- Record a 5000 paise operating expense.
  - Net profit: 4987 paise.
  - Inventory quantity/value: 0/0.
- Reverse the sale.
  - Inventory restored to 10 units / 10013 paise / 1001 average cost.
  - Revenue and COGS return to zero.
  - Operating expense remains 5000 paise.
  - Net profit becomes -5000 paise.

This confirms the floor-rounding policy, exhaust-stock COGS allocation, reversal restoration, and summary calculations reconcile without lost paise.

## Database Integrity Verification

The audit verified directly in PostgreSQL:

- Partial unique indexes prevent more than one active reversal request per sale or expense.
- `ReversalRequest_exactly_one_original` prevents a request from targeting both a sale and an expense.
- Sale, expense, inventory, and sale-item CHECK constraints enforce non-negative accounting state and the COGS formula.
- School-scoped composite foreign keys prevent cross-school references.

No schema drift was detected.

## Frontend Findings

Fixed:

- `401` responses now clear the token and notify the auth provider, allowing protected routes to redirect to login.
- Student dashboard no longer silently hides summary failures; it shows an error card and still renders quick actions.
- Product activation button is disabled while a toggle is in progress and reports errors.
- Suspended-business pages show suspension-specific messaging for sales, expenses, and products.
- Transaction pagination uses a named page-size constant instead of duplicated literals.

Resolved in Phase 1 final execution:

- Generic GET retry/backoff for transient network failures.
- Student multi-business selection.
- Product create/update idempotency.
- Product update business-status re-check under the business advisory lock.
- Expired idempotency cleanup command.
- Automated frontend tests.

Still not implemented in Phase 1:

- Background token refresh; tokens are validated per request.
- Reversal request pagination.
- Business reactivation, which has not been approved.
- Performance load test.

## False Positives Reviewed

The following suspected issues were reviewed and are not correctness bugs:

- Sale reversal inventory movement uses `item.unitCostPaise`, the original sale snapshot. This is intentional; the movement records the original cost basis, while the balance update restores `item.cogsPaise`.
- Expense reversal rows use `incurredAt = new Date()`. Reversal expenses are excluded from operating-expense totals and original transaction history uses the original expense date.
- Summary date filtering was not found to be incorrect.
- A 32-bit idempotency lock hash can collide, but correctness is enforced by the database unique constraint on `(schoolId, userId, operation, key)`.

## Conclusion

The Phase 1 financial integrity fixes address the material correctness, authorization, idempotency, and concurrency issues found during the audit. The financial core now has passing integration coverage for weighted-average costing, sale exhaustion, reversal restoration, suspension enforcement, idempotency scoping, and database-level invariants.

Remaining work is hardening and product-completeness work, not a known financial correctness defect.

## Phase 1 Final Execution Addendum

Date: 2026-11-21

Final execution completed the remaining in-scope Phase 1 items:

- Verified the sale-item CHECK constraints already present from the initial migration and added tests that assert them and reject invalid direct SQL writes.
- Added safe expired idempotency cleanup via `cleanupExpiredIdempotencyKeys()` and `pnpm --filter api cleanup:idempotency`.
- Added student business selection with `BusinessProvider`, `useBusiness`, and `BusinessSelector`.
- Added Vitest + React Testing Library frontend tests for API retry behavior, 401 token clearing, business selection/fallback, suspended-business restrictions, and approval idempotency-key submission.
- Added generic GET retry/backoff and per-product idempotency keys for activation/deactivation.
- Re-verified the full API suite, frontend suite, typecheck, lint, build, Prisma validation, migration status, schema drift, and a fresh-database migration.

Final verification results are recorded in `PHASE_1_FINAL_CLOSURE_REPORT.md`.