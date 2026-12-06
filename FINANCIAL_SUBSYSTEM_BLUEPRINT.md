# YouthBiz Financial Subsystem — Architecture & Implementation Blueprint

*Generated from repository inspection on 2026-11-20. Read-only analysis; no code modified.*

---

## 1. Existing Architecture

### 1.1 Database Models (Prisma Schema)

**Location:** `apps/api/prisma/schema.prisma`

| Model | Purpose | Key Fields | Constraints |
|-------|---------|------------|-------------|
| `School` | Tenant root | `id`, `name`, `slug` | `slug` unique |
| `User` | Auth + roles | `id`, `schoolId`, `username`, `passwordHash`, `role` (TEACHER/STUDENT), `status` | `unique(schoolId, username)`, `unique(id, schoolId)` |
| `Cohort` | Academic grouping | `id`, `schoolId`, `name`, `startDate`, `endDate` | `unique(schoolId, name)`, `unique(id, schoolId)` |
| `Team` | Student group | `id`, `schoolId`, `cohortId`, `name` | `unique(cohortId, name)`, `unique(id, schoolId, cohortId)` |
| `TeamMember` | Student→Team link | `id`, `schoolId`, `cohortId`, `teamId`, `userId` | `unique(cohortId, userId)` |
| `Business` | Student venture | `id`, `schoolId`, `teamId`, `name`, `status` (PENDING/APPROVED/REJECTED/SUSPENDED) | `unique(teamId)` — **one business per team** |
| `BusinessStatusEvent` | Status audit trail | `id`, `schoolId`, `businessId`, `event`, `note`, `createdById` | — |
| `Product` | Sellable item | `id`, `schoolId`, `businessId`, `name`, `sku`, `unit`, `isActive` | `unique(businessId, name)`, `unique(businessId, sku)` |
| `InventoryMovement` | **Permanent ledger** | `id`, `schoolId`, `businessId`, `productId`, `type`, `quantity`, `unitCostPaise`, `note`, `createdById`, `reversalOfId` | `unique(reversalOfId, businessId, schoolId, productId)` |
| `InventoryBalance` | **Current state** | `id`, `schoolId`, `businessId`, `productId`, `quantityOnHand`, `inventoryValuePaise`, `averageUnitCostPaise` | `unique(productId, businessId, schoolId)` + **4 CHECK constraints** |
| `Sale` | Revenue event | `id`, `schoolId`, `businessId`, `soldById`, `status` (COMPLETED/REVERSED), `totalPaise`, `note`, `soldAt`, `reversedAt`, `reversedById`, `reversalNote` | — |
| `SaleItem` | Sale line + COGS snapshot | `id`, `schoolId`, `businessId`, `saleId`, `productId`, `quantity`, `unitSellingPricePaise`, `unitCostPaise`, `revenuePaise`, `cogsPaise`, `costAdjustmentPaise`, `inventoryMovementId` | `unique(inventoryMovementId, ...)`, CHECK: `revenuePaise = qty * price`, `cogsPaise = qty * cost` |
| `Expense` | Operating cost | `id`, `schoolId`, `businessId`, `createdById`, `title`, `category`, `status` (ACTIVE/REVERSED), `amountPaise`, `incurredAt`, `reversalOfId` | `unique(reversalOfId, businessId, schoolId)`, CHECK: `amountPaise > 0` |
| `AuditLog` | Generic audit | `id`, `schoolId`, `actorId`, `action`, `entityType`, `entityId`, `metadata` | — |
| `IdempotencyKey` | Deduplication | `id`, `schoolId`, `userId`, `operation`, `key`, `requestHash`, `status` (PROCESSING/COMPLETED/EXPIRED), `responseStatus`, `responseBody`, `expiresAt` | `unique(schoolId, userId, operation, key)` |

**Key Relations:**
- School → (Users, Cohorts, Teams, Businesses, Products, Inventory, Sales, Expenses, IdempotencyKeys)
- Team → Business (1:1 via unique `teamId`)
- Product → InventoryBalance (1:1), InventoryMovement (1:N), SaleItem (1:N)
- Sale → SaleItem (1:N), InventoryMovement via SaleItem (1:1 per line)
- Expense self-referential for reversal (`reversalOfId`)

### 1.2 Financial Service Architecture

**Location:** `apps/api/src/services/`

| Service | Responsibility | Key Functions |
|---------|----------------|---------------|
| `financial.ts` | Read-only summaries & transaction history | `getSummary()`, `getTransactions()` |
| `inventory.ts` | Stock-in + weighted-average costing | `stockInTx()`, `stockIn()`, `getInventoryBalance()`, `getInventoryMovements()` |
| `sale.ts` | Sale creation + reversal | `createSaleTx()`, `createSale()`, `reverseSaleTx()`, `reverseSale()`, `getSales()`, `getSale()` |
| `expense.ts` | Expense creation + reversal | `createExpenseTx()`, `createExpense()`, `reverseExpenseTx()`, `reverseExpense()`, `getExpenses()`, `getExpense()` |
| `product.ts` | Product CRUD | `createProduct()`, `getProducts()`, `getProduct()`, `updateProduct()` |
| `idempotency.ts` | Request deduplication | `withIdempotency()`, `hashRequest()`, `extractIdempotencyKey()` |
| `business.ts` | Business lifecycle | `createBusiness()`, `approveBusiness()`, `rejectBusiness()`, `getBusinesses()`, `getBusiness()` |

**Transaction Boundaries:**
- All mutating operations use `prisma.$transaction()` wrapping a `*_Tx` inner function
- Inventory operations use `SELECT ... FOR UPDATE` on `InventoryBalance` for row-level locking
- Idempotency check + business logic execute in the **same transaction**

### 1.3 API Routes & Validation

**Location:** `apps/api/src/routes/`

| Route | Endpoints | Auth | Idempotency |
|-------|-----------|------|-------------|
| `products.ts` | `GET /:id`, `PATCH /:id`, `POST /:id/stock-in`, `GET /:id/inventory`, `GET /:id/inventory/movements` | Student (team member) | STOCK_IN |
| `businesses.ts` | `POST /`, `GET /`, `GET /:id`, `POST /:id/approve`, `POST /:id/reject`, `POST /:id/products`, `GET /:id/products`, `POST /:id/sales`, `GET /:id/sales`, `POST /:id/expenses`, `GET /:id/expenses`, `GET /:id/summary`, `GET /:id/transactions` | Student (create) / Teacher (approve) / Any (read) | SALE_CREATE, EXPENSE_CREATE |
| `sales.ts` | `GET /:id`, `POST /:id/reverse` | Student (team member) | SALE_REVERSE |
| `expenses.ts` | `GET /:id`, `POST /:id/reverse` | Student (team member) | EXPENSE_REVERSE |
| `teacher.ts` | `GET /businesses/pending` | Teacher | — |
| `auth.ts` | `POST /login`, `GET /me`, `POST /logout`, `POST /register-student` | Public (login/register) / Auth (me/logout) | — |

**Validation (Zod schemas in `@youthbiz/shared`):**
- `createSaleSchema`: items[productId, quantity≥1, unitSellingPricePaise≥1], note optional
- `reverseSaleSchema`: reversalNote optional
- `createExpenseSchema`: title, description, category (enum), amountPaise≥1, incurredAt optional
- `stockInSchema`: quantity≥1, unitCostPaise≥1, note optional
- Summary/transaction queries: date range, pagination

### 1.4 Frontend Financial Workflows

**Location:** `apps/web/src/pages/student/`

| Page | Workflow | Key Features |
|------|----------|--------------|
| `Dashboard.tsx` | Overview + quick actions | Shows summary stats for approved business; links to sale/expense/products/financials |
| `RecordSale.tsx` | Multi-line sale entry | Product selector (shows stock), qty input (max=stock), price in ₹, live line totals, idempotency key per submit |
| `RecordExpense.tsx` | Single expense entry | Title, description, category select, amount in ₹, idempotency key |
| `Products.tsx` | Product CRUD + stock-in + history | Add/edit/deactivate products, stock-in form (qty, unit cost ₹), movement history table |
| `Financials.tsx` | Summary view | Revenue, COGS, gross profit, expenses, net profit, inventory qty/value, sales/expense counts |
| `Transactions.tsx` | Paginated transaction history | Combined sales/expenses/reversals, filter by page, badge colors by type/status |

### 1.5 Authentication & Authorization

- **JWT** (stateless) with payload: `userId`, `schoolId`, `role`, `username`
- **Middleware:** `requireAuth` (validates token), `requireRole("TEACHER" | "STUDENT")`
- **School isolation:** All queries scoped by `schoolId` from token; never from request body
- **Student access:** Must be team member of the business's team (verified via `TeamMember`)
- **Teacher access:** Any business in their school

### 1.6 Inventory & Costing Logic

**Weighted-Average Costing (Moving Average):**
```
newQty = currentQty + stockInQty
newVal = currentVal + stockInQty * unitCostPaise
newAvgCost = newQty > 0 ? floor(newVal / newQty) : 0
```

**COGS at Sale Time (Snapshot):**
```
unitCostPaise = balance.averageUnitCostPaise (locked via FOR UPDATE)
if (balance.qty - saleQty === 0) {
  // Exhausting stock: absorb entire remaining value
  cogsPaise = balance.inventoryValuePaise
  costAdjustmentPaise = cogsPaise - saleQty * unitCostPaise  // ≥ 0 (rounding residual)
} else {
  // Partial sale
  cogsPaise = saleQty * unitCostPaise
  costAdjustmentPaise = 0
}
revenuePaise = saleQty * unitSellingPricePaise
```

**InventoryBalance UPDATE (atomic SQL):**
```sql
UPDATE "InventoryBalance"
SET "quantityOnHand" = "quantityOnHand" - :saleQty,
    "inventoryValuePaise" = "inventoryValuePaise" - :cogsPaise,
    "averageUnitCostPaise" = CASE
      WHEN "quantityOnHand" - :saleQty > 0
      THEN FLOOR(("inventoryValuePaise" - :cogsPaise) / ("quantityOnHand" - :saleQty))
      ELSE 0
    END
WHERE "id" = :balanceId AND "quantityOnHand" >= :saleQty
```

**CHECK Constraints (DB-level invariants):**
1. `quantityOnHand >= 0`
2. `inventoryValuePaise >= 0`
3. `averageUnitCostPaise >= 0`
4. Zero-state: `quantityOnHand != 0 OR (inventoryValuePaise = 0 AND averageUnitCostPaise = 0)`
5. Rounding policy: `quantityOnHand = 0 OR averageUnitCostPaise = inventoryValuePaise / NULLIF(quantityOnHand, 0)`

### 1.7 Reversal Mechanisms

**Sale Reversal:**
1. `UPDATE Sale SET status='REVERSED', reversedAt=now(), reversedById=..., reversalNote=... WHERE id=:id AND status='COMPLETED'` (claim pattern)
2. For each SaleItem: restore `InventoryBalance` (qty + item.qty, value + item.cogsPaise, recalc avg)
3. Create `InventoryMovement` type `REVERSAL_IN` with `reversalOfId` = original movement ID
4. Sale status becomes `REVERSED`; excluded from summaries

**Expense Reversal:**
1. `UPDATE Expense SET status='REVERSED' WHERE id=:id AND status='ACTIVE' AND reversalOfId IS NULL` (claim)
2. Create new Expense record: `status='REVERSED'`, `reversalOfId=original.id`, same amount, title="REVERSAL: ..."
3. Original expense excluded from summaries (filter `status='ACTIVE' AND reversalOfId IS NULL`)

### 1.8 Idempotency Implementation

**Location:** `apps/api/src/services/idempotency.ts`

**Algorithm:**
```typescript
withIdempotency(schoolId, userId, operation, key, requestHash, fn)
```
1. `INSERT INTO IdempotencyKey ... ON CONFLICT DO NOTHING RETURNING ...`
2. If inserted: `claimed=true`, row.status=`PROCESSING`
3. If conflict: `SELECT ... FOR UPDATE` existing row
4. Validate `requestHash` matches (409 if different payload)
5. Check expiry (24h TTL) → mark `EXPIRED` if expired
6. If `status=COMPLETED`: replay stored `responseStatus` + `responseBody`
7. If `status=PROCESSING` and not claimed: 409 (concurrent processing)
8. Execute callback `fn(tx)` → get `{status, body}`
9. `UPDATE IdempotencyKey SET status='COMPLETED', responseStatus=..., responseBody=...`
10. Return result

**Frontend:** `generateIdempotencyKey()` uses `crypto.randomUUID()` or timestamp+random fallback

**Operations:** `SALE_CREATE`, `EXPENSE_CREATE`, `STOCK_IN`, `SALE_REVERSE`, `EXPENSE_REVERSE`

### 1.9 Transaction Boundaries

| Operation | Transaction Scope |
|-----------|-------------------|
| Stock-in | `inventoryBalance` (FOR UPDATE) + `inventoryMovement` |
| Sale create | All product balances (FOR UPDATE, sorted by productId) + `inventoryMovement`(s) + `Sale` + `SaleItem`(s) |
| Sale reverse | `Sale` status claim + all `InventoryBalance` + `InventoryMovement`(s) |
| Expense create | `Expense` insert only |
| Expense reverse | `Expense` status claim + reversal `Expense` insert |
| Product create | `Product` insert only |
| Business create | `Business` + `BusinessStatusEvent` |

**Lock ordering:** Products sorted by `productId` in sale creation to prevent deadlocks

---

## 2. Complete Financial Workflows

### 2.1 Product Creation

| Step | Detail |
|------|--------|
| **User Action** | Student clicks "Add Product" → enters name, SKU, unit → submits |
| **API Endpoint** | `POST /api/businesses/:businessId/products` |
| **Validation** | `createProductSchema`: name required, SKU optional, unit default "piece" |
| **Service** | `productService.createProduct()` → verifies business APPROVED + student team membership |
| **DB Writes** | `Product` insert |
| **Related Records** | None (inventory balance created on first stock-in) |
| **Financial Calculations** | None |
| **Response** | Created product (201) |
| **Failure** | 403 if business not APPROVED / not team member; 409 duplicate name/SKU |

### 2.2 Inventory Stock-In

| Step | Detail |
|------|--------|
| **User Action** | Student clicks "Stock In" on product → enters quantity, unit cost (₹), note → submits |
| **API Endpoint** | `POST /api/products/:productId/stock-in` |
| **Validation** | `stockInSchema`: quantity≥1, unitCostPaise≥1 |
| **Service** | `inventoryService.stockInTx()` → `SELECT FOR UPDATE` on `InventoryBalance` → upsert if missing → compute new weighted average → update balance + create `InventoryMovement(STOCK_IN)` |
| **DB Writes** | `InventoryBalance` (upsert + update), `InventoryMovement` |
| **Related Records** | Movement linked to product, business, school, creator |
| **Financial Calculations** | Weighted-average: `floor((oldVal + qty*cost) / (oldQty + qty))` |
| **Response** | Updated balance (201) |
| **Failure** | 403 if business not APPROVED; 404 product not found; 409 idempotency conflict; rollback on any error |

### 2.3 Sale Creation

| Step | Detail |
|------|--------|
| **User Action** | Student adds line items (product, qty, selling price ₹) → submits |
| **API Endpoint** | `POST /api/businesses/:businessId/sales` |
| **Validation** | `createSaleSchema`: items[productId, quantity≥1, unitSellingPricePaise≥1], note optional |
| **Service** | `saleService.createSaleTx()` → verify access → aggregate duplicate productIds (error if different prices) → sort by productId → for each: `SELECT FOR UPDATE` balance → check stock → compute COGS (exhausting vs partial) → create `InventoryMovement(SALE)` → atomic UPDATE balance → create `Sale` + `SaleItem`(s) with snapshots |
| **DB Writes** | `InventoryMovement`(s), `InventoryBalance` update(s), `Sale`, `SaleItem`(s) |
| **Related Records** | Each SaleItem references its InventoryMovement via `inventoryMovementId` |
| **Financial Calculations** | Per-line: `revenuePaise = qty * sellingPrice`, `cogsPaise = qty * avgCost` (+ `costAdjustmentPaise` if exhausting), `totalPaise = Σ revenuePaise` |
| **Response** | Sale with items (201) |
| **Failure** | 400 insufficient stock / inactive product / no inventory; 403 business not APPROVED; 409 idempotency; rollback all |

### 2.4 Expense Creation

| Step | Detail |
|------|--------|
| **User Action** | Student enters title, description, category, amount (₹) → submits |
| **API Endpoint** | `POST /api/businesses/:businessId/expenses` |
| **Validation** | `createExpenseSchema`: title required, category enum, amountPaise≥1 |
| **Service** | `expenseService.createExpenseTx()` → verify access → insert `Expense` |
| **DB Writes** | `Expense` |
| **Related Records** | None |
| **Financial Calculations** | None (operating expense, not COGS) |
| **Response** | Created expense (201) |
| **Failure** | 403 business not APPROVED; 409 idempotency |

### 2.5 Sale Reversal

| Step | Detail |
|------|--------|
| **User Action** | Student clicks "Reverse" on sale → enters note → confirms |
| **API Endpoint** | `POST /api/sales/:saleId/reverse` |
| **Validation** | `reverseSaleSchema`: reversalNote optional |
| **Service** | `saleService.reverseSaleTx()` → find sale + items + business → claim via `UPDATE ... WHERE status='COMPLETED'` → for each item: restore `InventoryBalance` (qty + item.qty, value + item.cogsPaise, recalc avg) → create `InventoryMovement(REVERSAL_IN)` with `reversalOfId` |
| **DB Writes** | `Sale` status update, `InventoryBalance` update(s), `InventoryMovement`(s) |
| **Related Records** | Reversal movements link to original via `reversalOfId` |
| **Financial Calculations** | Restore exact `cogsPaise` from original SaleItem (includes any costAdjustmentPaise) |
| **Response** | Reversed sale (200) |
| **Failure** | 404 not found; 409 already reversed; 403 not team member; rollback all |

### 2.6 Expense Reversal

| Step | Detail |
|------|--------|
| **User Action** | Student clicks "Reverse" on expense → enters note → confirms |
| **API Endpoint** | `POST /api/expenses/:expenseId/reverse` |
| **Validation** | `reverseExpenseSchema`: reversalNote optional |
| **Service** | `expenseService.reverseExpenseTx()` → find original (must be ACTIVE, not a reversal) → claim via `UPDATE ... WHERE status='ACTIVE' AND reversalOfId IS NULL` → create reversal `Expense` with `status='REVERSED'`, `reversalOfId=original.id`, same amount |
| **DB Writes** | Original `Expense` status update, new reversal `Expense` |
| **Related Records** | Reversal links to original via `reversalOfId` |
| **Financial Calculations** | None (original amount excluded from summaries) |
| **Response** | `{ original, reversal }` (200) |
| **Failure** | 404 not found / already reversed; 403 not team member; 409 idempotency |

### 2.7 Financial Summary Generation

| Step | Detail |
|------|--------|
| **User Action** | Student/Teacher views Financials page or Summary tab |
| **API Endpoint** | `GET /api/businesses/:businessId/summary?from=&to=` |
| **Validation** | `summaryQuerySchema`: optional ISO datetime from/to |
| **Service** | `financialService.getSummary()` → verify access → aggregate: |
| | - Revenue: Σ `SaleItem.revenuePaise` where `Sale.status=COMPLETED` |
| | - COGS: Σ `SaleItem.cogsPaise` where `Sale.status=COMPLETED` |
| | - Gross Profit = Revenue - COGS |
| | - Operating Expenses: Σ `Expense.amountPaise` where `status=ACTIVE AND reversalOfId IS NULL` |
| | - Net Profit = Gross Profit - Operating Expenses |
| | - Inventory: Σ `InventoryBalance.quantityOnHand`, Σ `inventoryValuePaise` |
| | - Counts: completed sales, active expenses |
| **DB Writes** | None (read-only) |
| **Financial Calculations** | All in paise (integers); no floating point |
| **Response** | Summary object |
| **Failure** | 403/404 access denied |

---

## 3. Financial Integrity Architecture

| Mechanism | Implementation | Status |
|-----------|----------------|--------|
| **Integer paise representation** | All monetary fields `Int` (paise); frontend converts ₹ ↔ paise | ✅ Complete |
| **Weighted-average costing** | Moving average in `InventoryBalance.averageUnitCostPaise`; floor division | ✅ Complete |
| **COGS calculations** | Snapshot at sale time; exhausting sale absorbs full residual | ✅ Complete |
| **Inventory locking** | `SELECT ... FOR UPDATE` on `InventoryBalance` per product | ✅ Complete |
| **Atomic DB transactions** | `prisma.$transaction()` wrapping all mutating services | ✅ Complete |
| **Idempotency** | `IdempotencyKey` table + `withIdempotency()` wrapper; request hash validation | ✅ Complete |
| **Request hashing** | SHA-256 of JSON.stringify(body) | ✅ Complete |
| **Response replay** | Stored `responseStatus` + `responseBody` returned on duplicate key | ✅ Complete |
| **Expiry tombstones** | 24h TTL; `EXPIRED` status; auto-cleanup on next attempt | ✅ Complete |
| **Reversal protection** | Claim pattern (`UPDATE ... WHERE status=X`); unique `reversalOfId` constraint | ✅ Complete |
| **School isolation** | All queries filtered by `schoolId` from JWT; never from client | ✅ Complete |
| **Auditability** | `AuditLog` model (not yet fully wired); `BusinessStatusEvent`; `InventoryMovement` permanent ledger; `SaleItem` snapshots | ⚠️ Partial (AuditLog not wired to services) |

### 3.1 Inconsistencies Identified

| Issue | Location | Impact |
|-------|----------|--------|
| `AuditLog` model exists but no service writes to it | `apps/api/src/services/*.ts` | Audit trail incomplete; financial operations not logged |
| `costAdjustmentPaise` not constrained by CHECK | `SaleItem` model | Relies on service correctness; DB won't reject bad data |
| `Sale.totalPaise = SUM(SaleItem.revenuePaise)` not enforced in DB | Migration comment | Cross-row invariant; only service + tests enforce |
| No `ADJUSTMENT_IN/OUT` usage | InventoryMovement type enum | Adjustment types defined but no API/service for them |
| `averageUnitCostPaise` CHECK uses integer division | Migration SQL | Correct for non-negative (floor = trunc), but relies on PG behavior |

---

## 4. Complete Testing Architecture

### 4.1 Test Inventory

**Location:** `apps/api/src/__tests__/`

| File | Type | Coverage |
|------|------|----------|
| `financial.test.ts` | **Integration (API + DB)** | Full workflow: stock-in → sale → expense → summary → reversal → concurrency → acceptance scenario (638 lines) |
| `sale-concurrency.test.ts` | **Concurrency** | Identical key (dedup), conflicting key (at most 1) |
| `stockin-concurrency.test.ts` | **Concurrency** | Identical key, conflicting key, distinct keys all apply |
| `expense-concurrency.test.ts` | **Concurrency** | Identical key, conflicting key |
| `idempotency.test.ts` | **Unit/Integration** | Missing key, invalid key, replay, conflict, COMPLETED status, rollback on failure, retry, legacy PROCESSING, expiry, exact replay |
| `route-idempotency.test.ts` | **Integration** | Sale/expense create/reverse replay + conflict per route |
| `concurrency-harness.test.ts` | **Infra** | Barrier pattern validation |
| `tenant-isolation.test.ts` | **Security** | Token schoolId, /me ignores query param, cross-school login fails |
| `workflow.test.ts` | **Integration (E2E)** | Teacher→cohort→team→invitation→student→business→approve→product→stock-in→cross-school rejection |
| `auth.test.ts` | **Unit/Integration** | Login, /me, logout, suspended account, malformed payload |
| `helpers.ts` | **Test infra** | Second school creation/cleanup |

### 4.2 Coverage Matrix

| Operation | Unit | Service | API Integration | PostgreSQL | Concurrency | E2E |
|-----------|------|---------|-----------------|------------|-------------|-----|
| Product create | — | — | ✅ (workflow) | ✅ | — | ✅ |
| Stock-in | — | — | ✅ (financial) | ✅ (CHECKs) | ✅ (stockin-concurrency) | ✅ |
| Sale create | — | — | ✅ (financial) | ✅ (CHECKs) | ✅ (sale-concurrency) | ✅ |
| Expense create | — | — | ✅ (financial) | ✅ (CHECK) | ✅ (expense-concurrency) | ✅ |
| Sale reverse | — | — | ✅ (financial) | ✅ | ✅ (financial: concurrent reversal) | ✅ |
| Expense reverse | — | — | ✅ (financial) | ✅ | — | ✅ |
| Summary | — | — | ✅ (financial) | — | — | ✅ |
| Transactions | — | — | ✅ (financial) | — | — | — |
| Idempotency | ✅ | — | ✅ (route-idempotency) | ✅ | — | — |
| Tenant isolation | — | — | ✅ | — | — | — |
| Auth | — | — | ✅ | — | — | — |

### 4.3 Verified vs Untested Behaviour

| Verified (✅) | Untested / Gaps (⚠️) |
|---------------|----------------------|
| Weighted-average math (incl. fractional) | `ADJUSTMENT_IN/OUT` inventory movements |
| Exhausting sale absorbs residual | `AuditLog` writes |
| Concurrent stock-in/sale/expense dedup | Business suspend/reactivate |
| Idempotency replay + conflict + expiry | Cross-cohort team membership |
| Reversal restores exact COGS | Product deactivation during sale |
| Date filters on summary | Bulk operations |
| School isolation (token-based) | Soft-delete / archive |
| One business per team (DB constraint) | Multi-school admin |

---

## 5. Target Architecture

Based on existing product requirements and approved decisions, the intended complete financial subsystem:

### 5.1 Functional Modules

| Module | Scope |
|--------|-------|
| **Product Catalog** | CRUD, activation, SKU, unit |
| **Inventory Ledger** | Stock-in, weighted-average costing, movement history, adjustments |
| **Sales Engine** | Multi-line sales, COGS snapshots, inventory deduction, idempotency |
| **Expense Tracker** | Categorized operating expenses, idempotency |
| **Reversal Framework** | Sale reversal (inventory restore), expense reversal (compensating entry) |
| **Financial Reporting** | Summary (P&L), transaction history, date filters, pagination |
| **Audit & Compliance** | Immutable ledger, audit log, status history |

### 5.2 Database Relationships (Target)

```mermaid
erDiagram
    School ||--o{ User : "has"
    School ||--o{ Cohort : "has"
    School ||--o{ Team : "has"
    School ||--o{ Business : "has"
    School ||--o{ Product : "has"
    School ||--o{ InventoryMovement : "has"
    School ||--o{ InventoryBalance : "has"
    School ||--o{ Sale : "has"
    School ||--o{ Expense : "has"
    School ||--o{ AuditLog : "has"
    School ||--o{ IdempotencyKey : "has"

    Cohort ||--o{ Team : "has"
    Cohort ||--o{ TeamMember : "has"
    Cohort ||--o{ StudentInvitation : "has"

    Team ||--o{ TeamMember : "has"
    Team ||--|| Business : "owns (1:1)"

    Business ||--o{ Product : "has"
    Business ||--o{ InventoryMovement : "has"
    Business ||--o{ InventoryBalance : "has"
    Business ||--o{ Sale : "has"
    Business ||--o{ Expense : "has"
    Business ||--o{ BusinessStatusEvent : "has"

    Product ||--o{ InventoryMovement : "has"
    Product ||--|| InventoryBalance : "has (1:1)"
    Product ||--o{ SaleItem : "has"

    Sale ||--o{ SaleItem : "has"
    SaleItem ||--|| InventoryMovement : "references (1:1)"

    Expense ||--o| Expense : "reverses (self-ref)"

    InventoryMovement ||--o| InventoryMovement : "reverses (self-ref)"

    User ||--o{ TeamMember : "is"
    User ||--o{ Sale : "soldBy"
    User ||--o{ Expense : "createdBy"
    User ||--o{ InventoryMovement : "createdBy"
    User ||--o{ AuditLog : "actor"
    User ||--o{ IdempotencyKey : "owns"
```

### 5.3 Service Boundaries

| Service | Responsibility | Public API |
|---------|----------------|------------|
| `ProductService` | Product lifecycle | `create`, `get`, `list`, `update` |
| `InventoryService` | Stock-in, balance query, movements | `stockIn`, `getBalance`, `getMovements` |
| `SaleService` | Sale create, reverse, query | `createSale`, `reverseSale`, `getSales`, `getSale` |
| `ExpenseService` | Expense create, reverse, query | `createExpense`, `reverseExpense`, `getExpenses`, `getExpense` |
| `FinancialService` | Read-only reporting | `getSummary`, `getTransactions` |
| `IdempotencyService` | Deduplication wrapper | `withIdempotency`, `hashRequest`, `extractKey` |
| `BusinessService` | Business lifecycle | `createBusiness`, `approve`, `reject`, `get`, `list` |

### 5.4 API Boundaries

| Domain | Routes | Auth |
|--------|--------|------|
| Auth | `/api/auth/*` | Public + JWT |
| Cohort/Team/Invite | `/api/cohorts/*`, `/api/teams/*` | Teacher |
| Student | `/api/students/me/*` | Student |
| Business | `/api/businesses/*` | Student (create) / Teacher (approve) / Both (read) |
| Product | `/api/products/*` | Student (team) |
| Sales | `/api/sales/*`, `/api/businesses/:id/sales` | Student (team) |
| Expenses | `/api/expenses/*`, `/api/businesses/:id/expenses` | Student (team) |
| Financial | `/api/businesses/:id/summary`, `/api/businesses/:id/transactions` | Student (team) / Teacher |
| Teacher | `/api/teacher/*` | Teacher |

### 5.5 Financial Invariants

| Invariant | Enforcement |
|-----------|-------------|
| `quantityOnHand ≥ 0` | DB CHECK |
| `inventoryValuePaise ≥ 0` | DB CHECK |
| `averageUnitCostPaise = FLOOR(inventoryValuePaise / quantityOnHand)` when qty>0 | DB CHECK |
| Zero qty → zero value & zero avg cost | DB CHECK |
| `SaleItem.revenuePaise = quantity × unitSellingPricePaise` | DB CHECK |
| `SaleItem.cogsPaise = quantity × unitCostPaise` | DB CHECK |
| `Sale.totalPaise = Σ SaleItem.revenuePaise` | Service + test |
| One business per team | DB unique(`teamId`) |
| School isolation on all queries | Middleware + service |
| Reversal idempotent (can't reverse twice) | Claim pattern + unique `reversalOfId` |
| Idempotent mutations | `IdempotencyKey` table + wrapper |

### 5.6 Authorization Boundaries

| Role | Can Read | Can Write |
|------|----------|-----------|
| Teacher (school) | All businesses, products, sales, expenses, summaries | Approve/reject business, create cohort/team/invitation |
| Student (team) | Own business, products, sales, expenses, summary | Create product, stock-in, sale, expense, reverse own |
| Public | Login, register-student (with invitation) | — |

### 5.7 Transaction Boundaries

| Operation | Tables Modified | Locks |
|-----------|-----------------|-------|
| Stock-in | InventoryBalance, InventoryMovement | `FOR UPDATE` on balance |
| Sale create | InventoryBalance (N), InventoryMovement (N), Sale, SaleItem (N) | `FOR UPDATE` on each balance (sorted by productId) |
| Sale reverse | Sale, InventoryBalance (N), InventoryMovement (N) | `FOR UPDATE` on each balance |
| Expense create | Expense | — |
| Expense reverse | Expense (2 rows) | Claim UPDATE |
| Product create | Product | — |
| Business create | Business, BusinessStatusEvent | — |

### 5.8 Failure Recovery

| Failure Mode | Recovery |
|--------------|----------|
| Mid-transaction crash | PostgreSQL rollback (transaction atomicity) |
| Duplicate request | Idempotency key replay |
| Concurrent stock-in/sale | Row locks + claim pattern → one wins |
| Network timeout on reversal | Idempotency key allows safe retry |
| Expired idempotency key | Client generates new key; server marks EXPIRED |

### 5.9 Testing Requirements (Target)

| Layer | Required Coverage |
|-------|-------------------|
| Unit | Pure functions (costing math, hash, validation) |
| Service | Each `_Tx` function with mocked Prisma |
| API Integration | All routes with test DB |
| PostgreSQL | CHECK constraints, FK, unique indexes |
| Concurrency | 10+ parallel requests per mutating endpoint |
| E2E | Full teacher→student→business→sale→expense→summary→reversal |

---

## 6. Gap Analysis

| Area | Current Implementation | Target State | Gap | Priority |
|------|------------------------|--------------|-----|----------|
| **Audit Logging** | `AuditLog` model exists; no writes | All financial mutations write audit entries | No audit trail for financial ops | **High** |
| **Adjustment Movements** | Enum values `ADJUSTMENT_IN/OUT` defined; no API | Teacher/admin can correct inventory | Missing correction workflow | Medium |
| **Product Deactivation Guard** | Prevents sale of inactive product | Also prevent stock-in to inactive? | Inconsistent: can stock-in to inactive | Low |
| **Business Suspend/Reactivate** | Status enum has SUSPENDED/REACTIVATED; no API | Teacher can suspend business | Missing lifecycle ops | Medium |
| **Multi-Product Sale Atomicity** | Implemented (sorted locks) | Verified | ✅ Covered | — |
| **Cost Adjustment CHECK** | Not in DB | Add CHECK: `cogsPaise = quantity * unitCostPaise + costAdjustmentPaise` | Relies on service only | Medium |
| **Sale Total CHECK** | Cross-row; not in DB | Enforce via trigger or application | Σ revenue = totalPaise | Low |
| **Frontend Reversal UI** | Not implemented | Student can reverse sale/expense from UI | No "Reverse" button in Transactions/Financials | **High** |
| **Teacher Financial View** | BusinessDetail has summary tab | Full P&L, export, cohort rollup | Limited reporting | Medium |
| **Date Filter on Transactions** | Summary has from/to; transactions only pagination | Transactions should support date range | Inconsistent query params | Low |
| **Inventory Movement Export** | History view only | CSV export for audit | Missing | Low |
| **Soft Delete / Archive** | None | Archive old businesses/products | Data retention policy | Low |
| **Webhook / Event Bus** | None | External integrations (accounting) | Not in scope | — |
| **Multi-Currency** | INR only (paise) | Not in scope | — | — |

---

## 7. Implementation Roadmap

### Workstream 1: Audit Logging & Compliance (High Priority)
**Objective:** Implement comprehensive audit trail for all financial mutations.

| Item | Details |
|------|---------|
| **Dependencies** | None |
| **Files Affected** | `services/*.ts` (add audit writes), new `audit.ts` service, `AuditLog` model |
| **Scope** | Write `AuditLog` on: product create/update, stock-in, sale create/reverse, expense create/reverse, business status change |
| **Acceptance** | Every financial mutation creates `AuditLog` with actor, action, entity, metadata; queryable via API |
| **Required Tests** | Integration: verify audit entries exist after each operation; unit: audit service |

### Workstream 2: Frontend Reversal UI (High Priority)
**Objective:** Enable students to reverse sales/expenses from the UI.

| Item | Details |
|------|---------|
| **Dependencies** | API endpoints already exist (`POST /api/sales/:id/reverse`, `POST /api/expenses/:id/reverse`) |
| **Files Affected** | `web/src/pages/student/Transactions.tsx` (add reverse buttons), `Financials.tsx`, new confirmation modal |
| **Scope** | Add "Reverse" action to transaction rows; confirmation dialog with note; idempotency key; toast feedback |
| **Acceptance** | Student can reverse a sale/expense; UI updates immediately; reversed items show yellow badge |
| **Required Tests** | E2E: record sale → reverse → verify summary updates |

### Workstream 3: Adjustment Movements (Medium Priority)
**Objective:** Allow teachers to correct inventory discrepancies.

| Item | Details |
|------|---------|
| **Dependencies** | Audit logging (Workstream 1) |
| **Files Affected** | `services/inventory.ts` (add `adjustmentTx`), `routes/products.ts` (teacher-only POST `/:id/adjustment`), `web` teacher pages |
| **Scope** | Teacher-only endpoint: `POST /api/products/:id/adjustment` with `{ type: 'IN'|'OUT', quantity, unitCostPaise, note }`; creates `ADJUSTMENT_IN/OUT` movement; updates balance |
| **Acceptance** | Teacher can adjust stock; audit log captures; summary reflects change |
| **Required Tests** | Concurrency: concurrent adjustments; integration: adjustment + sale interaction |

### Workstream 4: Business Lifecycle Completion (Medium Priority)
**Objective:** Implement suspend/reactivate for businesses.

| Item | Details |
|------|---------|
| **Dependencies** | None |
| **Files Affected** | `services/business.ts` (add `suspendBusiness`, `reactivateBusiness`), `routes/businesses.ts`, `routes/teacher.ts`, `web` teacher pages |
| **Scope** | Teacher can suspend (blocks new sales/expenses) and reactivate; status events recorded |
| **Acceptance** | Suspended business rejects sales/expenses; reactivate restores |
| **Required Tests** | Integration: suspend → attempt sale → 403; reactivate → sale works |

### Workstream 5: Database Constraint Hardening (Medium Priority)
**Objective:** Move more invariants to DB level.

| Item | Details |
|------|---------|
| **Dependencies** | None |
| **Files Affected** | New migration: `prisma/migrations/XXXX_add_saleitem_costadj_check.sql` |
| **Scope** | Add CHECK: `cogsPaise = quantity * unitCostPaise + costAdjustmentPaise` on `SaleItem`; consider trigger for `Sale.totalPaise = SUM(revenuePaise)` |
| **Acceptance** | Direct SQL inserts violating invariants rejected |
| **Required Tests** | PostgreSQL integration: attempt bad inserts → constraint violation |

### Workstream 6: Enhanced Reporting (Low Priority)
**Objective:** Improve financial reporting for teachers.

| Item | Details |
|------|---------|
| **Dependencies** | None |
| **Files Affected** | `services/financial.ts` (add cohort rollup), `routes/teacher.ts` (cohort summary), `web/src/pages/teacher/` |
| **Scope** | Cohort-level P&L; CSV export for transactions; date filters on transactions endpoint |
| **Acceptance** | Teacher views cohort summary; exports CSV; transactions support `?from=&to=` |
| **Required Tests** | Integration: cohort summary math; API: date filter on transactions |

---

## 8. Final Deliverable: Technical Blueprint Summary

### 8.1 Architecture Diagram

```mermaid
graph TB
    subgraph Client["Frontend (React + Vite)"]
        Dashboard["Student Dashboard"]
        RecordSale["Record Sale"]
        RecordExpense["Record Expense"]
        Products["Products & Inventory"]
        Financials["Financial Summary"]
        Transactions["Transaction History"]
        RegisterBiz["Register Business"]
        TeacherDash["Teacher Dashboard"]
        TeacherBiz["Teacher Business Detail"]
        Approvals["Approvals"]
    end

    subgraph API["API (Express + TypeScript)"]
        Auth["Auth Routes"]
        Cohort["Cohort/Team/Invite Routes"]
        Biz["Business Routes"]
        Prod["Product Routes"]
        Sale["Sale Routes"]
        Exp["Expense Routes"]
        Fin["Financial Routes"]
        Teacher["Teacher Routes"]
    end

    subgraph Services["Service Layer"]
        Idem["Idempotency Service"]
        ProdSvc["Product Service"]
        InvSvc["Inventory Service"]
        SaleSvc["Sale Service"]
        ExpSvc["Expense Service"]
        FinSvc["Financial Service"]
        BizSvc["Business Service"]
    end

    subgraph DB["PostgreSQL (Prisma)"]
        School[(School)]
        User[(User)]
        CohortT[(Cohort)]
        Team[(Team)]
        TeamMem[(TeamMember)]
        BizM[(Business)]
        BizEvent[(BusinessStatusEvent)]
        ProdM[(Product)]
        InvMove[(InventoryMovement)]
        InvBal[(InventoryBalance)]
        SaleM[(Sale)]
        SaleItemM[(SaleItem)]
        ExpM[(Expense)]
        Audit[(AuditLog)]
        IdemKey[(IdempotencyKey)]
    end

    Client -->|HTTPS + JWT + Idempotency-Key| API
    API -->|Middleware: auth, role| Services
    Services -->|Prisma Client + $transaction| DB
    Idem -.->|Used by| SaleSvc
    Idem -.->|Used by| ExpSvc
    Idem -.->|Used by| InvSvc
```

### 8.2 Database Relationship Diagram

See Section 5.2 (Mermaid ER diagram).

### 8.3 Workflow Diagram: Sale Creation

```mermaid
sequenceDiagram
    participant Student
    participant Frontend
    participant API
    participant SaleSvc
    participant InvSvc
    participant DB

    Student->>Frontend: Add line items, submit
    Frontend->>API: POST /businesses/:id/sales (Idempotency-Key)
    API->>SaleSvc: createSaleTx()
    SaleSvc->>DB: BEGIN
    SaleSvc->>DB: SELECT FOR UPDATE InventoryBalance (per product, sorted)
    SaleSvc->>DB: Check stock, compute COGS
    SaleSvc->>DB: INSERT InventoryMovement(SALE)
    SaleSvc->>DB: UPDATE InventoryBalance (atomic SQL)
    SaleSvc->>DB: INSERT Sale + SaleItems
    SaleSvc->>DB: COMMIT
    DB-->>SaleSvc: Sale with items
    SaleSvc-->>API: 201 + Sale
    API-->>Frontend: 201 + Sale
    Frontend-->>Student: Success toast, refresh products
```

### 8.4 Current vs Target State Comparison

| Capability | Current | Target |
|------------|---------|--------|
| Product CRUD | ✅ | ✅ |
| Stock-in (weighted avg) | ✅ | ✅ |
| Multi-line sales | ✅ | ✅ |
| COGS (exhausting + partial) | ✅ | ✅ |
| Expense tracking | ✅ | ✅ |
| Sale reversal | ✅ | ✅ |
| Expense reversal | ✅ | ✅ |
| Financial summary | ✅ | ✅ |
| Transaction history | ✅ | ✅ |
| Idempotency (all mutations) | ✅ | ✅ |
| Concurrency safety | ✅ | ✅ |
| School isolation | ✅ | ✅ |
| Audit logging | ⚠️ Model only | ✅ Full |
| Adjustment movements | ⚠️ Enum only | ✅ API + UI |
| Business suspend/reactivate | ⚠️ Enum only | ✅ API + UI |
| Frontend reversal UI | ❌ | ✅ |
| CSV export | ❌ | ✅ |
| Cohort rollup reporting | ❌ | ✅ |

### 8.5 Prioritized Implementation Roadmap

| Phase | Workstream | Est. Effort | Dependencies |
|-------|------------|-------------|--------------|
| 1 | Audit Logging | 2-3 days | None |
| 1 | Frontend Reversal UI | 2 days | None |
| 2 | Adjustment Movements | 3 days | Audit Logging |
| 2 | Business Suspend/Reactivate | 2 days | None |
| 3 | DB Constraint Hardening | 1 day | None |
| 4 | Enhanced Reporting | 3 days | None |

### 8.6 Unresolved Design Decisions

| Decision | Options | Recommendation |
|----------|---------|----------------|
| **AuditLog storage** | Same DB vs separate audit DB | Same DB (simpler; school-isolated) |
| **Adjustment cost basis** | Use current avg cost vs manual entry | Manual `unitCostPaise` (teacher specifies) |
| **Cohort rollup** | Real-time aggregation vs materialized view | Real-time (data volume small) |
| **Soft delete** | `deletedAt` column vs archive tables | `deletedAt` + unique partial indexes |
| **Webhook events** | Polling vs push | Defer; not in current scope |

---

*End of Blueprint. This document reflects the actual repository state as of 2026-11-20. All file paths, function names, and schema definitions are verified against source code.*