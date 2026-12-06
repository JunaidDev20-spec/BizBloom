# Phase 1 Remaining Work

Date: 2026-11-21

This document lists hardening and product-completeness work that remains after the Phase 1 financial integrity fixes, Workstream A, and Phase 1 final execution. No critical or high-severity Phase 1 work remains.

Workstream A completed product idempotency, product mutation locking/suspension enforcement, and business approve/reject idempotency. Phase 1 final execution completed expired idempotency cleanup, student multi-business selection, frontend retry/backoff, frontend automated tests, and database-constraint verification. See `WORKSTREAM_A_PRODUCT_RELIABILITY_REPORT.md` and `PHASE_1_FINAL_CLOSURE_REPORT.md`.

## Completed in Workstream A

### 1. Product create/update idempotency

Status: Completed.

- `POST /api/businesses/:id/products` and `PATCH /api/products/:id` now use `withIdempotency`.
- Request hashes include `businessId` or `productId`.
- Replay, payload conflict, cross-target reuse, concurrent identical requests, and failed-operation retries are covered by tests.
- See `WORKSTREAM_A_PRODUCT_RELIABILITY_REPORT.md`.

### 2. Product mutations and business suspension

Status: Completed.

- Product create and update acquire the existing business advisory lock before the authoritative status check.
- Product updates re-read the product and business after acquiring the lock.
- Suspended businesses cannot create or modify products, including activation/deactivation.
- Product reads remain available after suspension.
- Race tests cover creation, update, activation/deactivation, post-suspension attempts, and reads.

### 3. Business approve/reject idempotency

Status: Completed.

- Teacher approval and rejection now use `withIdempotency`.
- Request hashes include the business ID.
- Replay, payload conflict, cross-business reuse, concurrent approve/reject, and different-key-after-completion cases are covered by tests.
- Status events and audit records remain transactionally consistent.

## Completed in Phase 1 Final Execution

### 4. Generic frontend retry/backoff for transient failures

Status: Completed.

- `apps/web/src/lib/api.ts` now retries failed `GET` requests twice with exponential backoff.
- Non-idempotent methods such as `POST`, `PATCH`, `PUT`, and `DELETE` are not retried.
- Frontend tests verify GET retry and POST no-retry behavior.

### 5. Student multi-business selection

Status: Completed.

- Added `BusinessProvider`, `useBusiness`, and `BusinessSelector`.
- Student pages now use the selected business instead of `businesses[0]`.
- Selection is persisted in `localStorage` and validated against the backend-returned business list.
- Registration supports selecting a team when a student belongs to multiple teams.
- Backend authorization remains authoritative.

### 6. Expired idempotency record cleanup

Status: Completed.

- Added `cleanupExpiredIdempotencyKeys()` and `pnpm --filter api cleanup:idempotency`.
- Cleanup deletes only `COMPLETED` and `EXPIRED` rows past the retention window.
- `PROCESSING` rows are never deleted; they are reclaimed only after the advisory lock proves the original transaction is finished.
- A test verifies old completed/expired rows are deleted while active and processing rows remain.

### 7. Sale-item database constraints

Status: Completed and reverified.

- The required constraints already exist from the initial migration:
  - `SaleItem_quantity_positive`
  - `SaleItem_unitSellingPricePaise_positive`
  - `SaleItem_unitCostPaise_non_negative`
  - `SaleItem_revenuePaise_equals_qty_times_price`
  - `SaleItem_cogsPaise_equals_qty_times_cost_plus_adjustment`
- No new migration was required because adding duplicate constraints would be incorrect.
- A test now asserts the constraints exist and rejects an invalid direct SQL update.

### 8. Automated frontend test suite

Status: Completed.

- Added Vitest, jsdom, and React Testing Library.
- Tests cover API retry behavior, 401 token clearing, business selection/fallback, suspended-business restrictions, and approval idempotency-key submission.

## Low Priority

### 9. No reactivation endpoint

Files:

- `apps/api/src/services/business.ts`
- `apps/api/src/routes/teacher.ts`

Issue:

- Suspension is one-way in the current API.
- The schema already has a `REACTIVATED` event type.

Suggested work:

- Add a teacher-only reactivation endpoint with reason, audit, and status event.
- Add tests for approved-to-suspended-to-approved transitions.

### 10. Reversal request lists are not paginated

Files:

- `apps/api/src/routes/reversal-requests.ts`
- `apps/api/src/services/reversal-request.ts`

Issue:

- Large schools may return large lists.

Suggested work:

- Add pagination and limits.
- Add indexes for teacher/student list queries if needed.

### 11. No performance load test

Issue:

- Advisory-lock serialization is correct but has not been load-tested.

Suggested work:

- Add a load test for concurrent sales, stock-ins, and suspensions on the same business.
- Measure p95 latency and lock wait time.

## Recommended Phase 2 Order

1. Reversal request pagination if list sizes become a problem.
2. Reactivation endpoint, if approved.
3. Performance load test for lock contention.
4. Operational scheduling of the idempotency cleanup command.

## Definition of Done for Phase 2

- Reversal request lists are paginated if product requirements demand it.
- Expired idempotency cleanup is scheduled by the deployment platform.
- Load testing confirms acceptable lock-wait and p95 latency.
- Full API, web, Prisma, and migration verification passes.