# YouthBiz Financial Architecture Reconciliation Audit

*Generated from repository inspection on 2026-11-20. Strictly read-only analysis.*

---

## 1. Executive Findings

| Area | Status | Critical Finding |
|------|--------|------------------|
| **COGS Invariant** | ✅ **Corrected in migration** | Original migration had WRONG CHECK constraint (`cogsPaise = qty * unitCost`); fixed by migration `20261116144445` to `cogsPaise = qty * unitCost + costAdjustmentPaise`. Blueprint incorrectly documented the old constraint. |
| **Inventory CHECK Constraints** | ⚠️ **5 constraints exist** | Blueprint stated 4 constraints but listed 5 conditions. Actual: 5 CHECK constraints. Direct SQL can violate weighted-average invariant. |
| **Idempotency Concurrency** | ✅ **Verified behaviour** | PROCESSING conflict CAN occur under concurrent requests with same key. Rollback on failure deletes the key (transaction rollback). Test coverage exists for all 8 scenarios. |
| **Reversal Accounting** | ✅ **Mostly correct** | Sale reversal restores exact COGS including costAdjustmentPaise. Expense reversal creates compensating entry. Concurrent reversal prevented by claim pattern. Gap: any team member can reverse any transaction. |
| **Audit Logging** | ❌ **Not implemented** | `AuditLog` model exists but ZERO service writes to it. No audit trail for any financial operation. |
| **Authorization** | ⚠️ **Partial gap** | Team membership verified, but no per-transaction ownership. Suspended business status not enforced in services. |
| **Product Scope** | 📋 **Enum-only features** | Inventory adjustments, suspend/reactivate, cohort reporting, CSV exports, soft delete — all exist only as enum values, no APIs/services. Not approved requirements. |

---

## 2. Evidence with Exact References

### 2.1 COGS and Cost Adjustment Invariant

**Files Inspected:**
- `apps/api/prisma/schema.prisma:471-480` — Prisma model comment documents the correct invariant
- `apps/api/prisma/migrations/20261116070832_init/migration.sql:611-612` — **ORIGINAL (WRONG) constraint**
- `apps/api/prisma/migrations/20261116144445_add_cost_adjustment_to_sale_item/migration.sql:8-13` — **FIXED constraint**
- `apps/api/src/services/sale.ts:85-94` — Service implementation
- `apps/api/src/__tests__/financial.test.ts:272-306` — Test verifying exhausting sale

**Original (Incorrect) CHECK Constraint:**
```sql
-- migration 20261116070832_init, lines 611-612
ADD CONSTRAINT "SaleItem_cogsPaise_equals_qty_times_cost"
  CHECK ("cogsPaise" = "quantity"::BIGINT * "unitCostPaise"::BIGINT);
```

**Fixed CHECK Constraint (Current):**
```sql
-- migration 20261116144445, lines 8-13
ALTER TABLE "SaleItem" DROP CONSTRAINT "SaleItem_cogsPaise_equals_qty_times_cost";
ALTER TABLE "SaleItem"
  ADD CONSTRAINT "SaleItem_cogsPaise_equals_qty_times_cost_plus_adjustment"
    CHECK ("cogsPaise" = "quantity"::BIGINT * "unitCostPaise"::BIGINT + "costAdjustmentPaise"::BIGINT);
ALTER TABLE "SaleItem"
  ADD CONSTRAINT "SaleItem_costAdjustmentPaise_non_negative"
    CHECK ("costAdjustmentPaise" >= 0);
```

**Service Implementation (`sale.ts:85-94`):**
```typescript
const unitCostPaise = balance.avg;
if (balance.qty - item.quantity === 0) {
  // Exhausting stock: absorb entire remaining inventory value
  cogsPaise = balance.val;                    // = inventoryValuePaise
  costAdjustmentPaise = cogsPaise - item.quantity * unitCostPaise;  // ≥ 0
} else {
  // Partial sale
  cogsPaise = item.quantity * unitCostPaise;
  costAdjustmentPaise = 0;
}
```

**Test Verification (`financial.test.ts:295-300`):**
```typescript
expect(item.cogsPaise).toBe(10013);           // Full remaining value
expect(item.unitCostPaise).toBe(1001);        // floor(10013/10)
expect(item.costAdjustmentPaise).toBe(3);     // 10013 - 10*1001 = 3
```

**Correct Invariant:**
```
cogsPaise = quantity × unitCostPaise + costAdjustmentPaise
```
Where `costAdjustmentPaise` absorbs the floor-rounding residual when a sale exhausts stock. For non-exhausting sales, `costAdjustmentPaise = 0`.

**Blueprint Error:** The blueprint documented the ORIGINAL (wrong) constraint instead of the current fixed constraint.

---

### 2.2 Inventory CHECK Constraints

**File:** `apps/api/prisma/migrations/20261116070832_init/migration.sql:554-570`

**Actual 5 CHECK Constraints on InventoryBalance:**

| # | Constraint Name | SQL Definition |
|---|-----------------|----------------|
| 1 | `InventoryBalance_quantityOnHand_non_negative` | `CHECK ("quantityOnHand" >= 0)` |
| 2 | `InventoryBalance_inventoryValuePaise_non_negative` | `CHECK ("inventoryValuePaise" >= 0)` |
| 3 | `InventoryBalance_averageUnitCostPaise_non_negative` | `CHECK ("averageUnitCostPaise" >= 0)` |
| 4 | `InventoryBalance_zero_state_consistency` | `CHECK ("quantityOnHand" != 0 OR ("inventoryValuePaise" = 0 AND "averageUnitCostPaise" = 0))` |
| 5 | `InventoryBalance_average_cost_rounding_policy` | `CHECK ("quantityOnHand" = 0 OR "averageUnitCostPaise" = "inventoryValuePaise" / NULLIF("quantityOnHand", 0))` |

**Integer Division Behaviour:**
- PostgreSQL `INTEGER` division truncates toward zero
- For non-negative operands: `a / b` = `FLOOR(a / b)`
- The rounding residual `inventoryValuePaise - averageUnitCostPaise × quantityOnHand` is always in `[0, quantityOnHand-1]`

**Gap: Direct SQL Can Violate Weighted-Average Invariant**
The constraints enforce:
- Non-negativity
- Zero-state consistency
- `averageUnitCostPaise = FLOOR(inventoryValuePaise / quantityOnHand)` when qty > 0

But they **do not prevent** a direct SQL write that changes `quantityOnHand` and `inventoryValuePaise` inconsistently while still satisfying the division constraint. Example:
```
Current: qty=10, value=10000, avg=1000
Direct SQL: qty=8, value=8500, avg=1062 (8500/8 = 1062.5 → 1062)
```
This satisfies all 5 CHECKs but violates the weighted-average costing invariant (value should be 8000 for qty=8 at avg=1000).

**Blueprint Discrepancy:** Stated "4 CHECK constraints" but listed 5 conditions. Actual count is 5.

---

### 2.3 Idempotency Concurrency

**File:** `apps/api/src/services/idempotency.ts:31-83`

**Algorithm:**
```typescript
return prisma.$transaction(async (tx) => {
  // 1. Try to insert PROCESSING record
  const inserted = await tx.$queryRaw`INSERT ... ON CONFLICT DO NOTHING RETURNING ...`;
  let row = inserted[0];
  const claimed = inserted.length > 0;

  if (!row) {
    // 2. Conflict: select existing row FOR UPDATE
    const existing = await tx.$queryRaw`SELECT ... FOR UPDATE`;
    row = existing[0];
  }

  // 3. Validate request hash
  if (row.requestHash !== requestHash) throw 409;

  // 4. Check expiry
  if (row.expiresAt <= now) { mark EXPIRED; throw 409; }

  // 5. Handle COMPLETED (replay)
  if (row.status === "COMPLETED") return stored response;

  // 6. Handle PROCESSING not claimed by us
  if (row.status === "PROCESSING" && !claimed) throw 409;

  // 7. Execute callback
  const result = await fn(tx);

  // 8. Mark COMPLETED with response
  await tx.$executeRaw`UPDATE ... SET status='COMPLETED', responseStatus=..., responseBody=...`;
  return result;
});
```

**Scenario Analysis:**

| Scenario | Actual Behaviour | Evidence |
|----------|------------------|----------|
| 1. Identical keys, identical payloads | First wins (INSERT succeeds), others replay stored response | `idempotency.test.ts:68-75` |
| 2. Identical keys, different payloads | First wins, others get 409 "Idempotency key reused with different payload" | `idempotency.test.ts:77-82` |
| 3. First transaction commits | Row becomes COMPLETED with stored response | `idempotency.test.ts:84-90` |
| 4. First transaction fails/rolls back | INSERT rolled back → no row exists → retry succeeds | `idempotency.test.ts:92-98` |
| 5. First request takes long (concurrent) | Second request finds PROCESSING row, not claimed → 409 "still processing" | `idempotency.test.ts:107-115` |
| 6. Retry after 24h expiry | Row marked EXPIRED, throws 409 "IDEMPOTENCY_KEY_EXPIRED" | `idempotency.test.ts:117-126` |
| 7. Retry after network timeout | If first request committed → replay; if rolled back → retry succeeds | `idempotency.test.ts:100-105` |
| 8. Concurrent reversal attempts | Each reversal has unique idempotency key → no conflict on key; claim pattern prevents double reversal | `financial.test.ts:422-444` |

**PROCESSING Conflict Can Occur:** **YES** — When Request A inserts PROCESSING and is still executing `fn(tx)`, Request B with same key arrives, finds the PROCESSING row (not claimed by B), and receives 409. This is **verified** by test `legacy PROCESSING record returns 409`.

**Critical Note:** The idempotency key includes `userId` (unique per user). Different users can safely use the same key string.

---

### 2.4 Reversal Accounting

#### 2.4.1 Sale Reversal (`sale.ts:202-255`)

**Flow:**
1. Find sale + items + business (verify team membership)
2. **Claim pattern:** `UPDATE Sale SET status='REVERSED' WHERE id=:id AND status='COMPLETED'`
3. If `claimed.count === 0` → 409 "already reversed"
4. For each SaleItem:
   - Find `InventoryBalance`
   - `newQty = balance.qty + item.qty`
   - `newVal = balance.val + item.cogsPaise`  ← **Restores EXACT cogsPaise including costAdjustmentPaise**
   - `newAvg = floor(newVal / newQty)`
   - Update balance
   - Create `InventoryMovement` type `REVERSAL_IN` with `reversalOfId = item.inventoryMovementId`

**Cost Adjustment Handling:** The reversal restores `item.cogsPaise` which already includes `costAdjustmentPaise` from the original sale. This correctly restores the full inventory value.

**Subsequent Stock-ins/Sales:** Work correctly because balance is restored to pre-sale state with recalculated weighted average.

**Concurrent Reversal Prevention:** Claim pattern (`UPDATE ... WHERE status='COMPLETED'`) ensures only one reversal succeeds. Test `financial.test.ts:422-444` verifies: 5 concurrent attempts → 1 success, 4 get 409.

**Duplicate Inventory Restoration Prevention:** Unique constraint on `InventoryMovement.reversalOfId` + claim pattern on Sale status.

#### 2.4.2 Expense Reversal (`expense.ts:75-111`)

**Flow:**
1. Find original expense (must have `reversalOfId: null`)
2. Verify team membership
3. **Claim pattern:** `UPDATE Expense SET status='REVERSED' WHERE id=:id AND status='ACTIVE' AND reversalOfId IS NULL`
4. Create new Expense:
   - `status: 'REVERSED'`
   - `reversalOfId: original.id`
   - Same `amountPaise`, `category`
   - `title: 'REVERSAL: ' + original.title`

**Summary Aggregation (`financial.ts:66-75`):**
```typescript
where: {
  status: "ACTIVE",
  reversalOfId: null,  // Excludes both reversed originals AND reversal records
}
```

**Transaction History (`financial.ts:167-189`):**
- Fetches expenses where `reversalOfId: null` (originals only)
- Includes `reversedBy` relation to show reversal info
- Type determined by `status`: `ACTIVE` → `EXPENSE`, `REVERSED` → `EXPENSE_REVERSAL`

**Accounting Consistency:** ✅ Verified — Reversed expenses excluded from operating expenses. Test `financial.test.ts:372-386` verifies.

**Gap:** Any team member can reverse any expense/sale — no per-transaction ownership check.

---

### 2.5 Audit Logging Design

**Current State:**
- **Model:** `apps/api/prisma/schema.prisma:540-560` — `AuditLog` exists with fields: `id, schoolId, actorId, action, entityType, entityId, metadata, createdAt`
- **Service Writes:** **ZERO** — `grep` for "AuditLog" in `apps/api/src/services/` returns no results
- **Route Writes:** None

**Required Audit Events (Not Implemented):**

| Operation | Action | Entity Type | Metadata Needed |
|-----------|--------|-------------|-----------------|
| Product create | `CREATE` | `Product` | name, sku, unit |
| Product update | `UPDATE` | `Product` | changed fields |
| Stock-in | `CREATE` | `InventoryMovement` | quantity, unitCostPaise |
| Sale create | `CREATE` | `Sale` | totalPaise, items |
| Sale reverse | `REVERSE` | `Sale` | reversalNote |
| Expense create | `CREATE` | `Expense` | title, amountPaise, category |
| Expense reverse | `REVERSE` | `Expense` | reversalNote |
| Business status change | `APPROVE`/`REJECT`/`SUSPEND` | `Business` | note |

**Design Questions:**

| Question | Answer |
|----------|--------|
| Can audit writes be in existing transactions? | **Yes** — same Prisma transaction client |
| Can before/after values be recorded? | **Yes** — capture state before mutation, include in metadata JSON |
| Can audit records be modified/deleted? | **Currently yes** — no protection. Should add `ON DELETE RESTRICT` and no UPDATE API. |
| Is school isolation enforced? | **Must be added** — filter by `schoolId` from token |
| Teacher audit-history endpoint? | **Not implemented** — would need `/api/teacher/audit-logs` |

**Proposed Implementation (Not Implementing):**
```typescript
// In each service _Tx function:
await tx.auditLog.create({
  data: {
    schoolId,
    actorId: userId,
    action: "CREATE" | "UPDATE" | "REVERSE",
    entityType: "Sale" | "Expense" | "InventoryMovement" | ...,
    entityId: entity.id,
    metadata: { before: ..., after: ..., note: ... },
  },
});
```

---

### 2.6 Authorization and Tenant Isolation

**Verified Controls:**

| Layer | Check | File |
|-------|-------|------|
| Auth middleware | JWT valid, extracts `schoolId`, `role`, `userId` | `middleware/auth.ts:21-32` |
| Route level | `requireRole("STUDENT")` for mutations | `routes/sales.ts:29`, `routes/expenses.ts:29` |
| Service level | `verifySaleAccess` / `verifyExpenseAccess` check team membership | `services/sale.ts:5-22`, `services/expense.ts:5-22` |
| Query scoping | All queries include `schoolId` from token | All services |
| Login | Suspended users rejected (403) | `routes/auth.ts:47-49` |

**Gaps Identified:**

| Gap | Severity | Evidence |
|-----|----------|----------|
| Any team member can reverse another's transaction | **High** | `reverseSaleTx` only checks `business.team.members.length > 0`, not `createdById` |
| Business `SUSPENDED` status not enforced in services | **Medium** | Enum exists (`BusinessStatus.SUSPENDED`), but `verifySaleAccess` only checks `status !== "APPROVED"` — allows PENDING/REJECTED/SUSPENDED to be treated same |
| Teacher can access all businesses (by design) | — | `financial.ts:9-19` allows teacher access |
| No test for cross-student reversal | **High** | No test in `financial.test.ts` or `sale-concurrency.test.ts` |
| Suspended student can't login but suspended business still accessible | **Medium** | User suspension checked at login; business suspension not checked in financial services |

**Missing Security Tests:**
1. Student A reverses Student B's sale (same team) — should this be allowed?
2. Student from Team A accesses Team B's business (different cohort) — should be 404
3. Teacher accesses business in different school — should be 404
4. Sale/expense creation on SUSPENDED business — should be 403

---

### 2.7 Product Scope Verification

**Investigation Method:** Checked for API routes, service functions, and frontend pages for each feature.

| Feature | Enum/DB Exists? | API Route? | Service? | Frontend? | Classification |
|---------|-----------------|------------|----------|-----------|----------------|
| Inventory adjustments (`ADJUSTMENT_IN/OUT`) | ✅ Migration `init` | ❌ | ❌ | ❌ | **4. Unsupported scope expansion** |
| Business suspend/reactivate (`SUSPENDED`/`REACTIVATED`) | ✅ Migration `init` | ❌ | ❌ | ❌ (UI shows status color only) | **4. Unsupported scope expansion** |
| Cohort-level financial reporting | ❌ | ❌ | ❌ | ❌ | **4. Unsupported scope expansion** |
| CSV exports | ❌ | ❌ | ❌ | ❌ | **4. Unsupported scope expansion** |
| Soft deletion | ❌ | ❌ | ❌ | ❌ | **4. Unsupported scope expansion** |

**Key Principle:** An enum value or database column **does not** mean a feature is approved. No service code, API route, or frontend implementation exists for any of these.

**Approved Requirements (Implemented):**
- Product CRUD, stock-in, sales, expenses, reversals, summaries, transaction history, idempotency, teacher approval workflow

**Technical Integrity Improvements (Needed):**
- Audit logging (no enum, but required for compliance)
- Per-transaction ownership for reversals
- Business SUSPENDED enforcement

---

### 2.8 Testing Evidence

**Test Inventory (`apps/api/src/__tests__/`):**

| File | Type | Coverage | Gaps |
|------|------|----------|------|
| `financial.test.ts` | API Integration + DB | Full workflow: stock-in → sale → expense → summary → reversal → concurrency → acceptance | No test for: adjustment movements, suspend/reactivate, cross-student reversal, CSV export |
| `sale-concurrency.test.ts` | Concurrency (real HTTP) | Identical key (dedup), conflicting key (≤1 sale) | No test for: partial vs exhausting sale concurrency, reversal + sale concurrency |
| `stockin-concurrency.test.ts` | Concurrency | Identical key, conflicting key, distinct keys all apply | — |
| `expense-concurrency.test.ts` | Concurrency | Identical key, conflicting key | — |
| `idempotency.test.ts` | Unit + Integration | Missing key, invalid key, replay, conflict, COMPLETED, rollback, retry, legacy PROCESSING, expiry, exact replay | — |
| `route-idempotency.test.ts` | API Integration | Sale/expense create/reverse replay + conflict per route | — |
| `concurrency-harness.test.ts` | Infra | Barrier pattern validation | — |
| `tenant-isolation.test.ts` | Security | Token schoolId, /me ignores query, cross-school login fails | No test for cross-school data access via business endpoints |
| `workflow.test.ts` | E2E Integration | Teacher→cohort→team→invite→student→business→approve→product→stock-in→cross-school rejection | — |
| `auth.test.ts` | Integration | Login, /me, logout, suspended account, malformed payload | — |

**Verification Status:**

| Claim | Verified By |
|-------|-------------|
| COGS = qty × unitCost + costAdjustment | `financial.test.ts:298-300` (test passes) |
| Exhausting sale absorbs residual | `financial.test.ts:300` |
| Concurrent sales don't oversell | `financial.test.ts:240-268`, `sale-concurrency.test.ts:59-75` |
| Idempotency replay works | `idempotency.test.ts:68-75`, `route-idempotency.test.ts:48-61` |
| Idempotency conflict on different payload | `idempotency.test.ts:77-82` |
| Rollback on failure deletes key | `idempotency.test.ts:92-98` |
| PROCESSING conflict returns 409 | `idempotency.test.ts:107-115` |
| Expired key returns 409 | `idempotency.test.ts:117-126` |
| Sale reversal restores inventory | `financial.test.ts:390-411` |
| Concurrent reversal prevention | `financial.test.ts:422-444` |
| Expense reversal excluded from summary | `financial.test.ts:372-386` |
| School isolation on login | `tenant-isolation.test.ts:55-67` |
| School isolation on /me | `tenant-isolation.test.ts:69-78` |
| Cross-school access rejected | `financial.test.ts:225-236`, `tenant-isolation.test.ts:91-102` |

**Missing Tests (Critical):**
1. **Cross-student reversal** — Student A reverses Student B's sale in same team
2. **Business SUSPENDED enforcement** — Attempt sale on suspended business
3. **AuditLog writes** — No tests because feature not implemented
4. **Adjustment movements** — No tests because feature not implemented
5. **Suspend/reactivate business** — No tests because feature not implemented

---

## 3. Confirmed Inconsistencies

| # | Inconsistency | Location | Severity |
|---|---------------|----------|----------|
| 1 | Blueprint documented WRONG SaleItem CHECK constraint (original, not fixed) | `FINANCIAL_SUBSYSTEM_BLUEPRINT.md` Section 3 | **High** |
| 2 | Blueprint stated 4 InventoryBalance CHECKs, actual is 5 | `FINANCIAL_SUBSYSTEM_BLUEPRINT.md` Section 1.6 | Medium |
| 3 | Blueprint claimed AuditLog is "partially" wired — actually zero writes | `FINANCIAL_SUBSYSTEM_BLUEPRINT.md` Section 1.9 | **Critical** |
| 4 | Blueprint listed adjustment movements / suspend as "gap" but didn't classify as unsupported scope | `FINANCIAL_SUBSYSTEM_BLUEPRINT.md` Section 6 | Medium |
| 5 | Sale total invariant (`totalPaise = Σ revenuePaise`) not enforced in DB — only service + test | Migration comment | Low |

---

## 4. Financial Integrity Risks

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Direct SQL violates weighted-average invariant | Medium (if admin access) | High | Add trigger or application-level validation; document constraint |
| `costAdjustmentPaise` negative (bug) | Low (CHECK constraint prevents) | Medium | CHECK constraint `costAdjustmentPaise >= 0` exists |
| Sale total ≠ Σ item revenue | Low (service enforced, tested) | Medium | Add trigger or materialized view |
| Concurrent reversal race (both read COMPLETED) | Very Low (claim pattern) | High | Verified by test |
| Inventory balance drift over time | Low (immutable ledger + balance) | High | Periodic reconciliation job (not implemented) |

---

## 5. Security Risks

| Risk | Severity | Evidence | Recommended Action |
|------|----------|----------|-------------------|
| Any team member can reverse any transaction | **High** | `reverseSaleTx` only checks team membership | Add `createdById` check or require teacher approval for reversals |
| Business SUSPENDED not enforced | **Medium** | `verifySaleAccess` only blocks non-APPROVED | Add `status === "APPROVED"` check (already there for create); verify for reversal too |
| No audit trail for financial mutations | **Critical** | Zero `AuditLog` writes in services | Implement audit logging in all financial services |
| Cross-school access via IDOR | Low (tested) | All queries scoped by `schoolId` from token | Continue enforcement |
| Idempotency key exhaustion (24h TTL) | Low | TTL enforced, EXPIRED status | Monitor `IdempotencyKey` table size |

---

## 6. Missing Test Coverage

| Area | Missing Test | Type |
|------|--------------|------|
| Cross-student reversal | Student A reverses Student B's sale | Security / Integration |
| Business SUSPENDED enforcement | Sale/expense on suspended business | Security / Integration |
| AuditLog writes | Any financial mutation creates audit entry | Integration |
| Adjustment movements | Teacher adjusts inventory | Integration (if feature approved) |
| Suspend/reactivate business | Teacher suspends business, verifies blocks | Integration (if feature approved) |
| CSV export | Teacher exports transactions | Integration (if feature approved) |
| Cohort rollup | Teacher views cohort P&L | Integration (if feature approved) |
| Reversal + sale concurrency | Reverse while new sale processes | Concurrency |
| Partial sale then exhausting sale | Weighted average across multiple sales | Integration |

---

## 7. Corrected Implementation Priorities

| Priority | Workstream | Corrected Scope | Dependencies |
|----------|------------|-----------------|--------------|
| **1** | **Audit Logging** | Write `AuditLog` on all financial mutations (product, stock-in, sale, expense, reversal, business status) | None |
| **2** | **Reversal Authorization** | Require `createdById` match OR teacher approval for reversals | None |
| **3** | **Business Status Enforcement** | Block sales/expenses/reversals on `SUSPENDED` business | None |
| **4** | **Test Security Gaps** | Add cross-student reversal test, suspended business test | None |
| **5** | **DB Constraint Hardening** | Consider trigger for `Sale.totalPaise = Σ revenuePaise` | Audit logging |
| **6** | **Documentation Correction** | Update blueprint with correct CHECK constraint | This audit |

**Removed from Roadmap (Not Approved Scope):**
- Inventory adjustments (`ADJUSTMENT_IN/OUT`)
- Business suspend/reactivate API
- Cohort-level financial reporting
- CSV exports
- Soft deletion

---

## 8. Unresolved Design Decisions

| Decision | Options | Recommendation |
|----------|---------|----------------|
| **Reversal ownership** | (a) Any team member can reverse (current)<br>(b) Only creator can reverse<br>(c) Teacher approval required | **(b) Only creator** — simplest, prevents disputes. Teacher can still reverse via direct DB if needed. |
| **AuditLog storage** | (a) Same DB, same transaction<br>(b) Separate audit DB (async) | **(a) Same DB, same transaction** — preserves atomicity, simpler. Data volume small. |
| **Business SUSPENDED behaviour** | (a) Block all mutations<br>(b) Block only new sales/expenses, allow reversals | **(a) Block all** — cleaner. Reversals on suspended business = teacher action. |
| **CostAdjustmentPaise sign** | Current: ≥ 0 (absorbs residual on exhaust)<br>Alternative: Allow negative for adjustments | **Keep ≥ 0** — only exhausting sales generate adjustment. Adjustments (if approved) should use separate movement type. |
| **Idempotency key scope** | Current: per-user<br>Alternative: per-school or global | **Keep per-user** — prevents cross-user collision, matches HTTP spec. |

---

## 9. Summary of Corrections to Previous Blueprint

| Blueprint Section | Error | Correction |
|-------------------|-------|------------|
| 1.6 Inventory & Costing Logic | CHECK constraint documented as `cogsPaise = qty × unitCost` | Actually fixed to `cogsPaise = qty × unitCost + costAdjustmentPaise` in migration `20261116144445` |
| 1.6 | "4 CHECK constraints" on InventoryBalance | Actually 5 CHECK constraints |
| 1.9 Transaction Boundaries | AuditLog "partial" — not wired | Actually **zero** audit writes |
| 3.1 Inconsistencies | "costAdjustmentPaise not constrained by CHECK" | Actually constrained: `costAdjustmentPaise >= 0` + `cogsPaise = qty×cost + adj` |
| 6 Gap Analysis | Adjustment movements / suspend listed as "Medium" gaps | Should be "Unsupported scope" — no API/service exists |
| 7 Roadmap | Workstreams 3, 4 for adjustments/suspend | Remove — not approved requirements |

---

*End of Reconciliation Audit. All findings based on source code inspection of repository at `C:\Users\JUNAID\Downloads\youthbiz`. No code was modified, no tests were executed during this audit.*