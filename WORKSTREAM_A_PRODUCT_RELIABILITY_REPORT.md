# Workstream A — Product and Business Operation Reliability Report

Date: 2026-11-21

## Executive Summary

Workstream A completed the three high-priority reliability items from `PHASE_1_REMAINING_WORK.md`:

1. Product creation and product update now use the existing idempotency infrastructure.
2. Product mutations now acquire the business advisory lock and reject mutations for suspended businesses.
3. Teacher business approval and rejection now use idempotency with replay-safe responses.

All new and existing API tests pass: **15 files, 141 tests**. Typecheck, web lint, web typecheck, web production build, Prisma validation, migration status, and schema drift checks pass.

No migration was required. No production data was modified.

## Initial Repository Findings

Before implementation:

- `POST /api/businesses/:id/products` called `productService.createProduct` directly.
- `PATCH /api/products/:id` called `productService.updateProduct` directly.
- Neither route used `withIdempotency`.
- `product.ts` did not import `acquireBusinessLock`.
- `createProduct` read the business and checked status before creating a product, but did not hold the business lock.
- `updateProduct` did not check business status at all.
- `POST /api/businesses/:id/approve` and `/reject` called `approveBusiness` / `rejectBusiness` directly.
- Approval and rejection used conditional updates, but retries after success returned `409` because the business was no longer `PENDING`.
- The idempotency operation enum had no product or business-review operations.

## Product Idempotency Implementation

Files changed:

- `apps/api/src/services/idempotency.ts`
- `apps/api/src/routes/businesses.ts`
- `apps/api/src/routes/products.ts`
- `apps/api/src/services/product.ts`

New idempotency operations:

- `PRODUCT_CREATE`
- `PRODUCT_UPDATE`

Request hashing:

- Product create hashes `{ businessId, ...body }`.
- Product update hashes `{ productId, ...body }`.

Behavior:

- Same key and same payload replay the original response.
- Same key and different payload return `409`.
- The same key cannot replay a response across a different product or business.
- Product create returns `201`; product update returns `200`.
- The idempotency record is committed with the product mutation in the same transaction.
- Failed product mutations roll back the idempotency claim, allowing a retry.

Service refactor:

- `createProductTx(tx, ...)` and `updateProductTx(tx, ...)` accept the idempotency transaction client.
- Public `createProduct` and `updateProduct` wrappers remain for compatibility and call the Tx functions inside their own transactions.

Tests added in `apps/api/src/__tests__/product-reliability.test.ts`:

- Product creation replay and payload conflict.
- Product update replay, audit count, and payload conflict.
- Cross-product and cross-business key reuse.
- Cross-team product update rejection.
- Concurrent identical product creations.
- Retry after a failed product update rolls back.
- Product creation racing with suspension.
- Product update racing with suspension.
- Activation/deactivation racing with suspension.
- Product reads after suspension.

## Business-Level Locking and Suspended-Business Policy

Files changed:

- `apps/api/src/services/product.ts`

Implementation:

- `createProductTx` acquires the business advisory lock before reading the business and checking status.
- `updateProductTx` reads the product's `businessId` first, acquires the business lock, then re-reads the product and business.
- Both paths reject `SUSPENDED` businesses:
  - Create: `Business is suspended; new products cannot be created`.
  - Update/activation/deactivation: `Business is suspended; products cannot be modified`.
- Non-approved businesses remain rejected with the existing approval message.
- Product reads do not check business status and continue to work after suspension.
- Existing products, inventory balances, sales, expenses, and audit history are unchanged.

Lock ordering:

- Idempotency advisory lock is acquired first by `withIdempotency`.
- Business advisory lock is acquired second by product services.
- Suspension and financial operations use the same order.
- No lock-order inversion was introduced.

Deadlock review:

- Product create/update never acquire the business lock before the idempotency lock.
- Product update's initial product read is outside the business lock and does not acquire another lock.
- Suspension, sale, expense, stock-in, and reversal paths already acquire the idempotency lock before the business lock.
- The transaction boundaries remain unchanged apart from moving product mutations into the caller-provided transaction.

## Business Approval/Rejection Idempotency

Files changed:

- `apps/api/src/services/idempotency.ts`
- `apps/api/src/routes/businesses.ts`
- `apps/api/src/services/business.ts`

New idempotency operations:

- `BUSINESS_APPROVE`
- `BUSINESS_REJECT`

Request hashing:

- `{ businessId, ...body }` for both approval and rejection.

Behavior:

- Identical retries replay the original `200` response.
- Different payloads with the same key return `409`.
- The same key cannot replay a response across a different business.
- A different key after a completed transition returns `409` and does not create another status event or audit record.
- Concurrent approve/reject attempts produce exactly one `200` and one `409`.
- Concurrent identical approvals produce two `200` responses and exactly one status event and audit record.
- Status event and audit writes remain inside the same transaction as the status update.

Service refactor:

- `approveBusinessTx` and `rejectBusinessTx` accept the idempotency transaction client.
- Public `approveBusiness` and `rejectBusiness` wrappers remain.

Tests added in `apps/api/src/__tests__/business-review-idempotency.test.ts`:

- Approval replay and payload conflict.
- Rejection replay and payload conflict.
- Cross-business key reuse.
- Concurrent approve/reject.
- Concurrent identical approvals.
- Different key after completion.

## Authorization and Tenant Isolation

Preserved behavior:

- Product create remains student-only and requires team membership.
- Product update remains student-only and requires team membership.
- Business approve/reject remain teacher-only.
- All services continue to scope by `schoolId`.
- Product update verifies the product belongs to the expected school and business.
- A student from another team in the same school cannot update a product they do not own; the service returns `403`.
- Existing tenant-isolation and authorization tests continue to pass.

The new cross-target test creates a second business for the same student in a second cohort, then verifies that the same idempotency key cannot replay a product update or product creation across businesses.

## Concurrency and Rollback Strategy

Product mutations:

- `withIdempotency` acquires the per-user idempotency lock.
- The product service acquires the per-business advisory lock.
- The business status is read after the lock is held.
- If suspension wins the lock, product mutation returns `403` and rolls back.
- If product mutation wins the lock, it commits before suspension can change the status.
- If the product mutation fails, the entire transaction, including the idempotency claim, rolls back.

Business approval/rejection:

- Conditional `updateMany` with `status: "PENDING"` guarantees one winner.
- The loser returns `409` and rolls back its idempotency claim.
- Status event and audit are written only by the winner in the same transaction.

## Tests Added and Exact Results

New test files:

- `apps/api/src/__tests__/product-reliability.test.ts` — 8 tests.
- `apps/api/src/__tests__/business-review-idempotency.test.ts` — 6 tests.

Targeted command:

`pnpm --filter api exec vitest run src/__tests__/product-reliability.test.ts src/__tests__/business-review-idempotency.test.ts`

Result:

- 2 files passed.
- 14 tests passed.
- Duration: 5.51s.

Full API command:

`pnpm --filter api test`

Result:

- 15 files passed.
- 141 tests passed.
- Duration: 30.60s.

The new tests inspect database records, not only HTTP responses:

- Product counts after replay and concurrent creation.
- Product fields after update replay.
- Product audit counts.
- Idempotency record status after completion and rollback.
- Business status, status-event counts, and audit counts after approval/rejection replay and concurrency.
- Product state after suspension races.
- Business status after suspension races.

## Verification Commands and Results

- `pnpm typecheck`
  - Shared and API `tsc --noEmit` passed.
- `pnpm --filter web lint`
  - `eslint .` passed.
- `pnpm --filter web exec tsc -b`
  - Passed.
- `pnpm --filter web build`
  - 46 modules transformed.
  - Production build succeeded in 220ms.
- `pnpm --filter api exec prisma validate`
  - Schema valid.
- `pnpm --filter api exec prisma migrate status`
  - 8 migrations found.
  - Database schema up to date.
- `pnpm --filter api exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script`
  - Empty migration; no schema drift.

## Frontend Changes

Files changed:

- `apps/web/src/pages/student/Products.tsx`
- `apps/web/src/pages/teacher/Approvals.tsx`

Changes:

- Product creation now sends a persistent idempotency key for the current form attempt and resets it after success.
- Product activation/deactivation sends an idempotency key.
- Business approval/rejection actions store an idempotency key for the action attempt and reuse it on retry.
- Existing product and approval workflows remain otherwise unchanged.

## Remaining Limitations

1. Idempotency keys are required for product create/update and business approve/reject. Clients that omit the header receive `400`.
2. Product toggle in the frontend currently generates a fresh idempotency key per click. The backend is idempotent, but a client-side lost-response retry can produce a second update audit if the user clicks again. A per-product key map would make this stricter.
3. Product update performs an initial product read outside the business lock to discover `businessId`. The authoritative product/business/status check happens after the lock, so correctness is preserved.
4. Business approval/rejection do not acquire the business advisory lock. They only transition `PENDING` businesses, and suspension only applies to `APPROVED` businesses, so there is no suspension race. Conditional updates handle concurrent approval/rejection.
5. Expired idempotency row cleanup remains outstanding.
6. Sale-item database constraints remain outstanding.
7. No frontend automated test suite exists yet.
8. No load test has been run for product mutation contention.

## Conclusion

Workstream A is complete for the requested scope. Product creation and updates are idempotent and serialized with suspension. Suspended businesses cannot create or modify products, while product reads and historical records remain available. Business approval and rejection are replay-safe and concurrency-safe.

The full API suite and all requested verification commands pass.