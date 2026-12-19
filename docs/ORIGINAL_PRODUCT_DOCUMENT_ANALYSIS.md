# YouthBiz — Original Product Document Analysis

> **Historical document.** The product was subsequently renamed to **BizBloom** and later **Biznovia**; all YouthBiz references below describe the same platform under its previous name.

**Source document:** `documentation/YouthBiz Independent Product Plan & Execution Audit.docx`
**Document date:** 16 November 2026 (stated as "v1.0")
**Document type:** Independent third-party audit and revision of an earlier internal product plan ("YouthBiz Product Planning & Execution Blueprint v1.0"). The DOCX is a review of that blueprint, not the blueprint itself.
**Compared against:** `YOUTHBIZ_COMPREHENSIVE_TECHNICAL_AUDIT.md` (2026-11-29) and `docs/PROJECT_CONTEXT.md`.

Tags used in this analysis match those in the source document:
- **[F]** — fact stated in the document
- **[A]** — assumption (the document's or the reviewer's)
- **[R]** — recommendation by the reviewer (not an approved requirement)

---

## 1. Original Product Vision and Objectives

### Core Positioning (§3, §14.1) [F]

> "YouthBiz is a supervised, persistent record-keeping and review system for school-run student businesses (ages 10–16)."

The document explicitly rejects differentiating through lessons or quizzes, calling lesson content "a content-production problem, not an engineering one" that occupies "the crowded space you said you'd avoid."

**Key objectives stated:**
- Persistent management system for school entrepreneurship programs.
- Teacher can see and review student business operations with accurate books.
- Not a simulation of play money; designed for recording real (or real-seeming) student transactions.
- Validate the core hypothesis with at least one real teacher before building beyond the core. [F]

### Fundamental Ambiguity Raised (§3) [F — not resolved]

> "Is this a simulation (play money) or a ledger of real student sales?"

The document flags this as an unresolved P0 decision. Section 5.4 of the original blueprint excludes real-money wallets, but the demo uses rupee transactions. The document does not resolve this — it requires the product owner to decide it before development begins.

---

## 2. Stated User Roles and Responsibilities

### Roles Named in the Document (§14.2)

| Role | Responsibility per document |
|---|---|
| Teacher | Owns cohorts and teams; approves businesses; monitors and reviews student performance |
| Student | Member of one team; operates that team's business |
| School admin | Explicitly deferred to post-MVP (§14.2) |
| Platform operator | Internal/support staff; audited access; explicitly deferred (§14.2) |

### Role Discrepancy vs Repository

**[F] Document says two roles for Day 1 MVP (teacher/student).** The repository implements three roles: `ADMIN`, `TEACHER`, `STUDENT`. The ADMIN role corresponds to the document's deferred "school admin" and partially to "platform operator." The implementation went further than the document's stated MVP scope — this is not a defect but a scope expansion.

**[F] "Coordinator" is listed as a stakeholder** in the document with no defined workflow. This role does not exist in the repository and was not given a distinct implementation.

**[F] "Administrators" are listed as end users** in §3 but the document states they have "no role, workflow or feature." The repository does implement a full ADMIN role.

---

## 3. Stated Requirements — MVP Scope (§4, §14.3)

The document defines a "vertical slice" MVP:

### A. Explicitly Stated Original Requirements

The following were marked Essential or Important in §4:

| Feature | Priority in doc | Notes |
|---|---|---|
| Login with 2 roles (teacher/student) | Essential | |
| Seeded demo school, teacher, students | Essential | Seed script only, not UI |
| Business create + submit + teacher approve/reject | Essential | Core supervision story |
| Product create (name, price) | Essential | Description deferrable |
| Stock-in with oversell prevention | Essential | |
| Sales (single-item minimum) | Essential | Multi-item a nice-to-have |
| Expenses recording | Essential | |
| Revenue, COGS, operating profit, inventory value | Essential | |
| Per-business P&L dashboard | Essential | |
| Void/reversal of a sale | Important — deferrable to Day 2 | Design now |
| Teams and members | Essential (data), deferrable (UI) | Seed first |
| Student enrollment | Deferrable | Seed now; UI later |
| School/program/cohort creation UI | Deferrable | Seed it |
| Tenant and team authorization | Essential | Cross-school access must be rejected |

The document's smallest passing acceptance test (§4):
> "A student logs in, and their team submits a business. The teacher approves it. The student adds a product, stocks 50 at ₹10, sells 35 at ₹20 and logs a ₹50 expense. A P&L page shows revenue 700, COGS 350, expenses 50, profit 300, and 15 units valued at 150. Cross-school and cross-team access is rejected. Everything else waits."

### A. Explicitly Out of Scope for MVP (§4, §14.3)

The following were explicitly excluded:

- Learning hub, lessons, quizzes, challenges, progress tracking
- Event-based sales (pop-up event channel)
- Pitch features and pitch images
- School-wide analytics dashboard (beyond per-business P&L)
- Charts and graphical reporting (Recharts dependency cut)
- CSV/export downloads
- Parent/guardian dashboard
- Payments of any kind
- Photo uploads for products

---

## 4. Financial and Business Logic Requirements (§6, §14.4, §14.9)

### A. Explicitly Stated Financial Rules

- **Money:** Integer paise only. Never float. [F]
- **Time zone:** IST for all date and report logic. [F]
- **Stock-in:** Recorded as an inventory movement with `unit_cost` — an inventory asset, not an operating expense. [F]
- **Cost method:** Moving weighted-average cost. COGS recognised at sale from snapshotted `unit_cost`. [F]
- **Expenses:** Operating expenses only. `Operating profit = revenue − COGS − expenses`. [F]
- **Ledger rows:** Append-only. Corrections via reversal rows with a `reverses_id`. Adjustments carry a reason code. [F]
- **Sales and stock-in:** Allowed only when business status is `APPROVED`. [F]
- **Business states:** `DRAFT → SUBMITTED → APPROVED | REJECTED(feedback)`, with feedback on rejection and ability to resubmit. [F]
- **Concurrency:** `UPDATE products SET on_hand = on_hand - n WHERE id=id AND on_hand >= n`, check affected row count, insert movement and sale in one transaction, backed by `CHECK (on_hand >= 0)`. [F]

### B. Already Implemented in Repository

Comparing against schema and audit findings:

| Requirement | Status |
|---|---|
| Integer paise throughout | ✅ Confirmed — schema uses `*Paise Int` fields |
| Weighted-average costing | ✅ Confirmed — `averageUnitCostPaise` on `InventoryBalance`; schema comments describe the algorithm |
| `unit_cost` and `unit_price` snapshotted on `SaleItem` | ✅ Confirmed — `unitSellingPricePaise` and `unitCostPaise` on `SaleItem` |
| Cost adjustment for exhausting-stock rounding residual | ✅ Confirmed — `costAdjustmentPaise` on `SaleItem` with schema comments explaining the algorithm |
| Append-only ledger with reversal records | ✅ Confirmed — `REVERSAL_IN`/`REVERSAL_OUT` movement types; `reversalOfId` on `InventoryMovement`; `SaleStatus.REVERSED` |
| `CHECK` constraints for `on_hand >= 0` and arithmetic invariants | ✅ Confirmed — raw SQL migration adds these explicitly (noted: Prisma can't express them in schema) |
| `recorded_by` equivalent (`soldById`, `createdById`) on ledger rows | ✅ Confirmed — `soldById` on `Sale`; `createdById` on `InventoryMovement` |
| Adjustment movement types with reason | ✅ Confirmed — `ADJUSTMENT_IN`/`ADJUSTMENT_OUT` movement types; `reason` field on `ReversalRequest` |
| Business status gating (only APPROVED can record sales) | ✅ Confirmed — `business-suspension.test.ts` tests this; mentioned in audit |
| Reversal/void flow | ✅ Confirmed — `reversal-request.ts` route and service; `ReversalRequest` model |
| `occurred_at` / `soldAt` timestamp separate from `created_at` | ✅ Confirmed — `soldAt` on `Sale` |

### C. Requirements Raised but Not Verifiable Without Code Inspection

| Requirement | Gap |
|---|---|
| "Investment ₹500 / capital contribution" entity | Not present in schema — the document says to either model a capital contribution entry or explicitly exclude cash position from MVP. The schema has no capital/investment model. This was likely excluded, but it is not documented as a decision. |
| `occurred_at` on expenses (separate from `createdAt`) | Not confirmed — expense model not fully inspected |
| Expense category field | Confirmed exists (`ExpenseCategory` enum) but categories themselves not verified against document expectations |

---

## 5. Data Model Requirements (§6, §14.5)

### A. Stated Required Entities

The document lists: schools, users (role, school_id), cohorts, teams, team_members, businesses (+ business_status_events), products, inventory_movements (type, qty, unit_cost, source ref), sales, sale_items (unit_price/cost snapshots), expenses (category), audit_logs.

### B. Already Implemented

All entities above are present in the schema. Additional models in the repository beyond what the document specified:

- `AcademicYear` and `EnterpriseProgram` — institutional lifecycle not in the document's data model but present in the repository
- `BusinessPlan` — formal plan approval workflow; more elaborate than the document's simple `DRAFT → SUBMITTED → APPROVED` business state
- `GuardianConsent` with verification methods — not mentioned in the document's data model
- `Invitation` with token and expiry — not in the document's data model
- `IdempotencyKey` — not in the document's data model
- `ProgramEnrollment` — not in the document's data model

These additions go beyond what the document required but are consistent with the product's institutional purpose.

### C. Schema Decisions the Document Required to Be Documented

The document calls for a `DATABASE.md` with the final schema, constraints, and signed-off decisions. **This file does not exist in the repository.** The decisions are embedded in schema comments and migration files but are not surfaced as a readable document.

### D. `memberships` Table

The document recommends against a `memberships` table for MVP, preferring `users.school_id + role`. [R]
The repository implements this recommendation — users have a single `schoolId` with no memberships indirection.

---

## 6. Architecture Requirements (§5, §14.6)

### A. Stated [F]

- React/Vite/TS, Express, Postgres, Prisma, Zod: appropriate, no change needed.
- pnpm workspaces with `packages/shared` for Zod schemas.
- Express 5 required (Express 4 doesn't catch async errors).
- Raw SQL migrations for `CHECK` constraints Prisma can't express.
- Six modules: auth, org, business, catalog-inventory, finance, audit. Cross-module calls through service functions only, never direct table access.
- Cut Recharts and Postman.

### B. Implemented [F confirmed]

- Express 5.3.0 in use. ✅
- pnpm workspaces with `packages/shared`. ✅
- Raw SQL migrations for `CHECK` constraints. ✅
- Recharts not present in `package.json`. ✅
- Module count is higher than six (14 route files, 18 services), but the architecture is modular — services don't import each other's Prisma models directly. Not a contradiction but worth confirming.

### C. Not Implemented [R — not a requirement]

- **Playwright E2E tests:** The document lists this as a P1 requirement. No `playwright.config.ts` exists in the repository. Only unit/integration tests via Vitest are present. This is a gap from the document's perspective.
- **CI pipeline:** Recommended but no CI config exists in the repository.

---

## 7. Authorization Requirements (§7, §14.7)

### A. Stated [F]

- Authorization matrix (role × resource × action) to be written in `docs/AUTHZ.md`.
- A generated test suite that hits every endpoint with each role and with foreign-school and foreign-team resources.
- Object-level checks (IDOR prevention) explicitly required.

### B. Implemented

- `requireAuth` and `requireRole` middleware confirmed in audit.
- `tenant-isolation.test.ts` confirmed in repository.

### C. Not Present

- `docs/AUTHZ.md` does not exist. The authorization matrix was required but was never written as a document.
- Whether every endpoint is covered by a foreign-school/foreign-team test is unverified.

---

## 8. Security Requirements (§7, §14.11)

### A. Demo Tier — Stated Required [F]

| Requirement | Status |
|---|---|
| Hashed passwords (bcrypt or argon2) | ✅ bcryptjs, 10 rounds |
| Zod validation on every endpoint | ✅ shared Zod schemas; not independently verified per-endpoint |
| Role and school checks on every route | ✅ middleware exists; full coverage unverified |
| httpOnly + SameSite cookies with CSRF protection if cookie-based | ❌ Not implemented — JWT in localStorage |
| Seeded accounts only in non-production, with production seed guard | ❌ Not confirmed — no production guard observed |
| No real student data in demo | ✅ Demo-only seed data confirmed |

### B. Real Deployment Tier — Explicitly Deferred [F]

Rate limiting, audit logging of reads, backups, incident process, data retention/deletion policy, parental consent flow, DPDP Act 2023 compliance review, hosting region decisions, pen test. None of these are expected to be in the current build.

### C. Auth Mechanism Decision (§7) [F — required, partially resolved]

The document says "auth mechanism is unspecified (session vs JWT)." The repository chose JWT with localStorage storage. The document flags httpOnly cookies + CSRF as the more secure path if cookie-based auth is used. This decision was made by the previous developer and not documented as a deliberate choice.

---

## 9. Student Credential Model (§7, §14.3) [F — required, not verified]

The document states:
> "10–16-year-olds typically have no school email. Teacher-issued usernames and temporary passwords, teacher-initiated reset, no student email collection." [R]

The repository has a user model with `username` and no `email` field (confirmed from the audit's `AuthUser` interface). This aligns. However:
- Teacher-initiated password reset workflow: **not confirmed** as implemented.
- Temporary password / first-login forced reset: **not confirmed**.

---

## 10. Testing Requirements (§9, §14.9)

### A. Acceptance Criteria Stated in the Document [F]

| Module | Criterion |
|---|---|
| Finance | Demo scenario: revenue 70,000 paise, COGS 35,000, expenses 5,000, profit 30,000, 15 units at 15,000 paise; second stock-in at different cost yields correct weighted-average COGS |
| Inventory | 25 concurrent sales of qty 1 on stock 10: exactly 10 succeed, `on_hand = 0`, never negative; `on_hand = SUM(movements)` for every product after every test |
| Reversals | Voiding a sale restores stock and reverses revenue and COGS; original row unchanged |
| Auth | Invalid/expired credentials rejected; passwords never stored or logged |
| Authz | Every endpoint × role × foreign-school/foreign-team returns 403/404; zero cross-tenant reads |
| Workflow | Sale on a non-approved business is rejected |
| Validation | Malformed payloads rejected with 400 on every endpoint |
| E2E | Playwright runs the full lifecycle on staging after each deploy |
| Deployment | Fresh deploy runs migrations, health check passes, seed refused in production |

### B. Status vs Repository

- Finance, inventory, concurrency, reversal, auth, tenant-isolation, and workflow tests: **confirmed present** as named test files.
- Playwright E2E: **not present**.
- Production seed guard: **not confirmed**.
- Formal authz matrix test generated from a document: **not present**.

---

## 11. Deferred / Out-of-Scope Items (Document's Own List) [F + R]

The following appear in the document as either deferred P2 items (§13) or items explicitly removed from the committed plan:

| Item | Document classification |
|---|---|
| Learning hub, lessons, quizzes, challenges, progress tracking | P2 — explicitly contradicts §3 positioning; removed from committed plan |
| Event-based sales (pop-up events) | P2 — described as "unvalidated, high-risk change late in the week" |
| Evaluation rubric | P2 — only if validation supports it |
| Charts/graphs | Unnecessary — dependency cut |
| Pitch features, product images | Unnecessary |
| CSV export / PDF reports | Deferrable |
| DB triggers for immutability enforcement | P1 before pilot, not before demo |
| PostgreSQL row-level security (RLS) | P1 before pilot, not before demo |
| Parent/guardian dashboard | P2 |
| Notifications | P2 |
| School admin UI | Deferred to post-MVP (§14.2) |
| Platform operator access controls | Deferred |

---

## 12. Contradictions and Open Questions

### E. Contradictions Requiring Clarification

**E1 — Business state machine mismatch.**
The document defines the business lifecycle as `DRAFT → SUBMITTED → APPROVED | REJECTED(feedback)` with resubmission. The repository implements `PENDING → APPROVED | REJECTED | SUSPENDED`. There is no `DRAFT` or `SUBMITTED` state on the `Business` model itself. The repository uses a separate `BusinessPlan` model with `DRAFT → SUBMITTED → APPROVED | CHANGES_REQUESTED | REJECTED`, which is a richer version of the document's business state. Whether this fully satisfies the document's intent or introduces a distinction that confuses the user journey is unresolved.

**E2 — School admin role.**
The document defers a "school admin" role to post-MVP. The repository implements a full `ADMIN` role with academic year management, program management, teacher assignments, and guardian consent workflows. This is a scope expansion. The question is whether the product owner approved this expansion or whether it occurred during Kilo development without explicit sign-off.

**E3 — Guardian consent workflow.**
Not mentioned at all in the document's MVP scope, data model, or user journeys. The repository has a full consent model with verification methods and withdrawal history. The document mentions parental consent only in the security section as a legal/compliance requirement for real-deployment — not as an in-app UI workflow. Whether guardian consent belongs in the MVP or was added prematurely is an open question.

**E4 — Academic years and enterprise programs.**
The document makes no mention of academic years, enterprise programs, cohort terms, or program enrollment statuses. These are institutional scaffolding layers added by the repository. They may be appropriate for a school setting, but they were not part of the original document's design and have no acceptance criteria in that document.

**E5 — Business objectives field.**
The document says the "business objectives" field is unnecessary and should be "folded into description." Whether the repository's `BusinessPlan` model's fields reflect or contradict this is unverified.

**E6 — Multi-item sales.**
The document says "single-item sale is enough for MVP." The repository implements `Sale` with `SaleItem[]` (confirmed in schema), which supports multi-item sales. This is an enhancement beyond MVP, not a contradiction, but it was built before the core was validated.

**E7 — `docs/AUTHZ.md` and `DATABASE.md` are required but absent.**
The document explicitly requires these two files to exist before development begins (§15). Neither exists. This means development proceeded without the required design lock documentation.

---

## 13. Product Decisions Requiring Clarification from the Product Owner

These are unresolved questions from the document that affect what to build, in what order, and whether current implementation is correct.

1. **Simulation vs real ledger.** Is YouthBiz recording real student transactions (physical sales at events) or a simulated exercise with play-money? The answer determines whether teacher verification of entries matters and whether DPDP Act 2023 compliance is relevant now.

2. **Is the current ADMIN role the intended scope?** The document deferred school admin to post-MVP. The repository has a full ADMIN role with significant functionality. Was this explicitly approved, or did it grow during Kilo development?

3. **Is the Business Plan model the intended submission workflow?** The document describes a simple `DRAFT → SUBMITTED → APPROVED | REJECTED` state directly on the business. The repository implements this as a separate `BusinessPlan` entity alongside a simpler `Business` model that starts at `PENDING`. Do both need to exist, or should they be unified?

4. **Does guardian consent belong in the current MVP?** The document mentions parental consent only as a legal requirement for real deployment. The repository has a full in-app guardian consent workflow. Is this feature complete enough for MVP or was it built ahead of schedule?

5. **Are academic years and enterprise programs in scope for the current MVP?** These layers add significant administrative complexity not described in the original document. If the target is a single school running a single program, is this abstraction necessary now?

6. **Has any teacher or school been interviewed or piloted with?** The document repeatedly flags this as a P0 risk. The repository was built without confirmed evidence of customer validation.

7. **What is the student credential model?** Are teacher-issued usernames the intended approach? Is there a first-login password reset flow? Can a teacher reset a student's password from the UI?

8. **Is Playwright E2E testing a current requirement?** The document lists it as a P1 item before staging. It is not in the repository. Is this a gap to fill now or deferred?

9. **What is the deployment target?** Hosting region, managed Postgres provider, and backup plan are all undefined. This affects whether DPDP Act 2023 applies to the current state of the system.

10. **Are Days 2 and 5 of the original Kilo plan (learning hub and event-based sales) still in scope?** The document explicitly recommends removing them. Confirm they are not planned for the current development phase.

11. **Should `docs/AUTHZ.md` and `DATABASE.md` be created now?** The document requires them before development. Creating them now would close a documentation gap and reduce ambiguity during future feature work.
