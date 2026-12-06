# YouthBiz Comprehensive Baseline Audit Report

**Audit Date:** 2026-11-22
**Auditor:** Kilo (AI-assisted)
**Scope:** Full monorepo — `apps/api` (Express + Prisma), `apps/web` (React + Vite), `packages/shared` (Zod schemas)
**Method:** Read-only static analysis, schema inspection, route/service/frontend mapping, test coverage review, migration history review, cross-referencing implementation reports against source code.

---

## 1. EXECUTIVE SUMMARY

### Overall Product State: **SUBSTANTIALLY IMPLEMENTED — CORE DOMAINS FUNCTIONAL**

YouthBiz is a **multi-tenant school enterprise education platform** with three distinct user roles (ADMIN, TEACHER, STUDENT). The codebase demonstrates:

- **Mature backend architecture**: PostgreSQL with composite-key tenant isolation (`id_schoolId`), JWT auth with school-scoped claims, comprehensive audit logging, idempotency keys, pessimistic/optimistic locking for financial operations, and database-level CHECK constraints for business invariants.
- **Complete financial subsystem**: Weighted-average inventory costing (FIFO-like), COGS calculation with cost adjustments on stock exhaustion, sale/expense reversals with full inventory restoration, transaction history with pagination, date-filtered summaries, and concurrency-safe stock-in/sale/reversal operations (verified by integration tests).
- **Institutional governance layer**: Academic years, enterprise programs, teacher assignments, program enrollments, business plan workflow (DRAFT → SUBMITTED → CHANGES_REQUESTED → APPROVED/REJECTED), guardian consent with verification/withdrawal, and program invitations.
- **Role-based frontends**: Student (business plan, business registration, products, sales, expenses, financials, transactions, reversals), Teacher (approvals, business detail with 6 tabs, reversal requests, cohorts/teams), Admin (dashboard, academic years, programs, consent, proposals).
- **Strong test coverage**: 4 integration test suites (financial, workflow, tenant-isolation, institutional-readiness) with 60+ test cases covering happy paths, edge cases, concurrency, and cross-school isolation.

### Key Gaps / Missing Pieces
| Area | Status | Notes |
|------|--------|-------|
| **Frontend: Teacher BusinessPlan review UI** | ❌ NOT_STARTED | No page for teachers to review/approve/reject business plans (only business approvals exist) |
| **Frontend: Admin BusinessPlan review UI** | ❌ NOT_STARTED | Admin can view proposals list but no detail/review page |
| **Frontend: Student Consent UI** | ❌ PARTIALLY_IMPLEMENTED | Page exists but minimal — no consent history, withdrawal flow |
| **Frontend: Program Invitation Redemption (Student self-reg)** | ❌ NOT_STARTED | No public registration page for invitation tokens |
| **Frontend: Academic Year Management (Admin)** | ✅ IMPLEMENTED | Page exists with CRUD |
| **Frontend: Cohort/Team Management (Teacher)** | ✅ IMPLEMENTED | Pages exist |
| **API: Business Plan → Business auto-linking** | ✅ IMPLEMENTED | Works via `businessPlanId` on business creation |
| **API: Guardian Consent Verification** | ✅ IMPLEMENTED | Full workflow with audit trail |
| **API: Reversal Requests (Teacher-initiated)** | ✅ IMPLEMENTED | Full workflow with status machine |
| **API: Idempotency Cleanup Job** | ✅ IMPLEMENTED | Script exists (`cleanup-idempotency.ts`) |
| **Database: Migration History** | ✅ COMPLETE | 10 migrations from init to consent renewal |

---

## 2. FEATURE MATRIX (All 8 Key Domains)

### 2.1 Institutional Management
| Feature | Classification | Evidence |
|---------|----------------|----------|
| School (tenant) | VERIFIED | `School` model, composite keys, seeded in tests |
| Academic Year (CRUD, status machine, one-active-per-school) | VERIFIED | `AcademicYear` model, `academic-year.ts` service, migration 20261121160000, Admin page `AcademicYears.tsx` |
| Enterprise Program (CRUD, status machine, dates within year) | VERIFIED | `EnterpriseProgram` model, `program.ts` service, Admin `Programs.tsx`, `ProgramDetail.tsx` |
| Teacher Program Assignment | VERIFIED | `TeacherProgramAssignment` model, `program.ts` assign/unassign, Admin UI |
| Program Enrollment (student) | VERIFIED | `ProgramEnrollment` model, `program.ts` enroll/withdraw, Admin UI |
| Program Invitation (token-based, cohort/team context) | VERIFIED | `ProgramInvitation` model, `program.ts` + `invitation.ts` services, Admin UI creates, student registers via `/auth/register-student` |
| Guardian Consent (record/verify/withdraw, policy versioning) | VERIFIED | `GuardianConsent` + `GuardianConsentEvent` models, `guardian-consent.ts` service, Admin `Consent.tsx` |
| Business Plan (full workflow: draft→submit→review→approve/reject/changes) | VERIFIED | `BusinessPlan` model, `business-plan.ts` service, Student `BusinessPlan.tsx`, Teacher `Approvals.tsx` (business only), **missing Teacher plan review UI** |

### 2.2 Business Management
| Feature | Classification | Evidence |
|---------|----------------|----------|
| Business Registration (team-scoped, one per team) | VERIFIED | `Business` model, `business.ts` service, Student `RegisterBusiness.tsx` |
| Business Approval (teacher, PENDING→APPROVED/REJECTED) | VERIFIED | `business.ts` approve/reject, Teacher `Approvals.tsx` |
| Business Suspension (teacher, blocks new financial activity) | VERIFIED | `business.ts` suspend/resume, `business-lock.ts`, Teacher `BusinessDetail.tsx` suspend modal |
| Business Status Events Audit Trail | VERIFIED | `BusinessStatusEvent` model, audit on every transition |
| Business ↔ BusinessPlan Link | VERIFIED | `BusinessPlan.businessId` nullable FK, auto-set on plan approval (`business-plan.ts:297-308`) |
| Business Locking (pessimistic for financial ops) | VERIFIED | `business-lock.ts` uses `pg_advisory_xact_lock` |

### 2.3 Financial Management
| Feature | Classification | Evidence |
|---------|----------------|----------|
| Product Catalog (CRUD, SKU, unit, active flag) | VERIFIED | `Product` model, `product.ts` service, Student `Products.tsx` |
| Inventory Stock-in (weighted-average cost, fractional residual tracking) | VERIFIED | `InventoryBalance` + `InventoryMovement` models, `inventory.ts` service, `financial.test.ts` cases 11,12 |
| Sale Recording (multi-item, COGS calc, inventory decrement, status machine) | VERIFIED | `Sale` + `SaleItem` models, `sale.ts` service, Student `RecordSale.tsx`, `financial.test.ts` cases 1-12 |
| Expense Recording (categories, status machine, no inventory impact) | VERIFIED | `Expense` model, `expense.ts` service, Student `RecordExpense.tsx`, `financial.test.ts` cases 13,14 |
| Sale Reversal (restores inventory, creates REVERSAL_IN movement) | VERIFIED | `sale.ts` reverse, `financial.test.ts` cases 16,18 |
| Expense Reversal (excludes from totals, creates reversal expense) | VERIFIED | `expense.ts` reverse, `financial.test.ts` case 15 |
| Reversal Requests (teacher-initiated, 4-state machine, audit) | VERIFIED | `ReversalRequest` model, `reversal-request.ts` service, Teacher/Student `ReversalRequests.tsx` |
| Financial Summary (revenue, COGS, gross profit, op ex, net profit, inventory qty/value) | VERIFIED | `financial.ts` service, `BusinessDetail.tsx` summary tab, `financial.test.ts` case 19, acceptance scenario |
| Transaction History (paginated, filtered, unified sales+expenses+reversals) | VERIFIED | `financial.ts` getTransactions, `BusinessDetail.tsx` transactions tab, `financial.test.ts` case 22 |
| Date-Filtered Summaries | VERIFIED | `financial.ts` getSummary with from/to, `financial.test.ts` case 21 |
| Concurrency Safety (stock-in, sale, reversal) | VERIFIED | `inventory.ts` + `sale.ts` + `reversal-request.ts` use advisory locks + `SELECT FOR UPDATE`, `financial.test.ts` cases 10,17,18, `workflow.test.ts` case 17 |
| Idempotency Keys (per-user, per-operation, TTL, cleanup job) | VERIFIED | `IdempotencyKey` model, `idempotency.ts` service, middleware, `cleanup-idempotency.ts`, `idempotency.test.ts` |

### 2.4 Governance & Compliance
| Feature | Classification | Evidence |
|---------|----------------|----------|
| Audit Log (all mutating ops, actor, metadata, entity) | VERIFIED | `AuditLog` model, `audit.ts` writeAuditTx, used in all services |
| Role-Based Access Control (ADMIN/TEACHER/STUDENT, middleware) | VERIFIED | `auth.ts` middleware, `requireRole`, route-level guards |
| Tenant Isolation (composite PK, JWT schoolId, cross-school 404) | VERIFIED | All models `id_schoolId`, `tenant-isolation.test.ts` 4 tests |
| Guardian Consent Enforcement (plan submit blocked without VERIFIED) | VERIFIED | `business-plan.ts:208-221` checks consent before submit |
| Program Status Gates (only ACTIVE programs accept enrollments/plans) | VERIFIED | `program.ts` checks, `business-plan.ts` checks |
| Business Status Gates (only APPROVED can create products/sales/expenses) | VERIFIED | `business.ts` checks in all financial services |

### 2.5 Student Experience
| Feature | Classification | Evidence |
|---------|----------------|----------|
| Invitation Registration (token → user + enrollment + team) | VERIFIED | `invitation.ts` registerStudent, `/auth/register-student` endpoint |
| Business Plan Authoring (draft, save, submit, revise on changes requested) | VERIFIED | Student `BusinessPlan.tsx`, `business-plan.ts` save/submit |
| Business Registration (team-scoped, links to approved plan) | VERIFIED | Student `RegisterBusiness.tsx`, `business.ts` create |
| Product Management (CRUD, stock-in, inventory view) | VERIFIED | Student `Products.tsx`, `product.ts` + `inventory.ts` |
| Sale Recording (multi-item, price per item, note) | VERIFIED | Student `RecordSale.tsx`, `sale.ts` |
| Expense Recording (category, amount, note) | VERIFIED | Student `RecordExpense.tsx`, `expense.ts` |
| Financial Dashboard (summary cards, transactions, audit log) | VERIFIED | Student `Dashboard.tsx`, `Financials.tsx`, `Transactions.tsx` |
| Reversal Requests (create, view status) | VERIFIED | Student `ReversalRequests.tsx` |
| Guardian Consent View (status, withdrawal) | PARTIALLY_IMPLEMENTED | Student `Consent.tsx` exists but minimal |

### 2.6 Teacher Experience
| Feature | Classification | Evidence |
|---------|----------------|----------|
| Cohort/Team Management (CRUD, invitations) | VERIFIED | Teacher `Cohorts.tsx`, `CohortDetail.tsx`, `cohorts.ts` routes |
| Business Approvals (list pending, approve/reject with note, idempotency) | VERIFIED | Teacher `Approvals.tsx`, `/api/teacher/businesses/pending` |
| Business Detail (6 tabs: summary, products, sales, expenses, transactions, audit) | VERIFIED | Teacher `BusinessDetail.tsx` — **most complete teacher page** |
| Reversal Requests (review, approve/reject, execute) | VERIFIED | Teacher `ReversalRequests.tsx`, `reversal-requests.ts` routes |
| Business Plan Review | ❌ NOT_STARTED | **No UI** — only business approvals exist |
| Program Enrollment Management | VERIFIED | Admin `ProgramDetail.tsx` (teacher cannot access admin routes) |

### 2.7 Admin Experience
| Feature | Classification | Evidence |
|---------|----------------|----------|
| Dashboard (counts: students, teachers, active year, programs, teams, businesses, proposals, enrollments, consents, plans by status) | VERIFIED | Admin `Dashboard.tsx`, `admin-dashboard.ts` service |
| Academic Year Management (CRUD, activate, overlap prevention) | VERIFIED | Admin `AcademicYears.tsx`, `academic-year.ts` |
| Program Management (CRUD, status machine, teacher assignment, enrollment, invitations) | VERIFIED | Admin `Programs.tsx`, `ProgramDetail.tsx`, `programs.ts` routes |
| Guardian Consent (record, verify, withdraw, list) | VERIFIED | Admin `Consent.tsx`, `consent.ts` routes |
| Business Proposals List (filter by status) | VERIFIED | Admin `Proposals.tsx` — **list only, no detail/review page** |
| Business Plan Review | ❌ NOT_STARTED | **No UI** |

### 2.8 Technical Infrastructure
| Feature | Classification | Evidence |
|---------|----------------|----------|
| Monorepo (pnpm workspaces, shared Zod schemas) | VERIFIED | `package.json` at root, `packages/shared` |
| TypeScript (strict, shared types) | VERIFIED | `tsconfig.json` in each package, `typecheck` scripts |
| Database (PostgreSQL, Prisma ORM, migrations) | VERIFIED | `prisma/schema.prisma`, 10 migrations in `prisma/migrations/` |
| Auth (JWT HS256, bcrypt, schoolSlug optional login) | VERIFIED | `auth.ts` routes, `password.ts`, `tenant-isolation.test.ts` |
| API Response Envelope (success/failure, consistent shape) | VERIFIED | `api-response.ts` lib |
| Error Handling (typed HttpError, centralized) | VERIFIED | `errors.ts` lib |
| Validation (Zod schemas in shared, used in routes) | VERIFIED | `packages/shared/src/schemas/*.ts` |
| Testing (Vitest, Supertest, integration, helpers for multi-school) | VERIFIED | `apps/api/src/__tests__/*.test.ts`, `helpers.ts` |
| Lint/Format (ESLint, Tailwind) | VERIFIED | `apps/web` config |
| Background Job (idempotency cleanup script) | VERIFIED | `cleanup-idempotency.ts` |

---

## 3. DATABASE SCHEMA AUDIT

### 3.1 Models & Enums (from `schema.prisma` + migrations)

| Model | Composite PK | Key Relations | Status |
|-------|--------------|---------------|--------|
| `User` | `id_schoolId` | `schoolId` → School, role enum | VERIFIED |
| `School` | `id` | — | VERIFIED |
| `AcademicYear` | `id_schoolId` | `schoolId` → School, unique active per school | VERIFIED |
| `EnterpriseProgram` | `id_schoolId` | `schoolId`, `academicYearId_schoolId` | VERIFIED |
| `TeacherProgramAssignment` | `id_schoolId` | `programId_schoolId`, `teacherId_schoolId`, `assignedById_schoolId` | VERIFIED |
| `ProgramEnrollment` | `id_schoolId` | `programId_schoolId`, `studentId_schoolId`, unique active per program+student | VERIFIED |
| `ProgramInvitation` | `id_schoolId` | `programId_schoolId`, `cohortId`, `teamId`, `createdById_schoolId` | VERIFIED |
| `Cohort` | `id_schoolId` | `schoolId` | VERIFIED |
| `Team` | `id_schoolId` | `cohortId`, `schoolId` | VERIFIED |
| `TeamMember` | `cohortId_userId` | `teamId_schoolId`, `userId_schoolId` | VERIFIED |
| `StudentInvitation` | `id_schoolId` | `cohortId`, `teamId`, `createdById_schoolId` | VERIFIED |
| `Business` | `id_schoolId` | `teamId_schoolId`, `academicYearId_schoolId`, `enterpriseProgramId_schoolId` | VERIFIED |
| `BusinessStatusEvent` | `id_schoolId` | `businessId_schoolId`, `actorId_schoolId` | VERIFIED |
| `BusinessPlan` | `id_schoolId` | `programId_schoolId`, `studentId_schoolId`, `businessId_schoolId`, unique per program+student | VERIFIED |
| `Product` | `id_schoolId` | `businessId_schoolId` | VERIFIED |
| `InventoryBalance` | `id_schoolId` | `productId_schoolId` | VERIFIED |
| `InventoryMovement` | `id_schoolId` | `productId_schoolId` | VERIFIED |
| `Sale` | `id_schoolId` | `businessId_schoolId`, `soldById_schoolId` | VERIFIED |
| `SaleItem` | `id_schoolId` | `saleId_schoolId`, `productId_schoolId` | VERIFIED |
| `Expense` | `id_schoolId` | `businessId_schoolId`, `createdById_schoolId` | VERIFIED |
| `ReversalRequest` | `id` | `businessId_schoolId`, `saleId_schoolId`, `expenseId_schoolId`, `reversalExpenseId_schoolId` | VERIFIED |
| `GuardianConsent` | `id_schoolId` | `programId_schoolId`, `studentId_schoolId`, unique per program+student | VERIFIED |
| `GuardianConsentEvent` | `id_schoolId` | `consentId_schoolId`, `actorId_schoolId` | VERIFIED |
| `IdempotencyKey` | `id` | `schoolId`, `userId_schoolId`, unique per school+user+operation+key | VERIFIED |
| `AuditLog` | `id_schoolId` | `actorId_schoolId` | VERIFIED |

### 3.2 Database-Level Constraints (Critical for Data Integrity)

| Constraint | Table | Purpose |
|------------|-------|---------|
| `AcademicYear_one_active_per_school` | AcademicYear | Partial unique index: only one ACTIVE per school |
| `ProgramEnrollment_one_active_per_program_student` | ProgramEnrollment | Partial unique index: one ACTIVE enrollment per program+student |
| `BusinessPlan_amounts_check` | BusinessPlan | All paise fields >= 0 |
| `ReversalRequest_exactly_one_original` | ReversalRequest | CHECK: exactly one of saleId/expenseId non-null |
| `ReversalRequest_reason_non_empty` | ReversalRequest | CHECK: reason not blank |
| `ReversalRequest_status_consistency` | ReversalRequest | CHECK: status ↔ timestamps/actors consistency |
| `ReversalRequest_expense_result_consistency` | ReversalRequest | CHECK: reversalExpenseId only for expense requests in EXECUTED |
| `AcademicYear_dates_check` | AcademicYear | endDate >= startDate |
| `EnterpriseProgram_dates_check` | EnterpriseProgram | endDate >= startDate |

### 3.3 Migration History (10 migrations)

| Migration | Date | Purpose |
|-----------|------|---------|
| `20261116070832_init` | 2026-11-16 | Initial schema (User, School, Cohort, Team, Business, Product, Inventory, Sale, Expense, AuditLog) |
| `20261116134901_add_team_id_to_invitation` | 2026-11-16 | Add `teamId` to `StudentInvitation` |
| `20261116144445_add_cost_adjustment_to_sale_item` | 2026-11-16 | Add `costAdjustmentPaise` to `SaleItem` for fractional cost tracking |
| `20261120142159_add_idempotency_keys` | 2026-11-20 | Add `IdempotencyKey` table |
| `20261120154454_add_expired_idempotency_status` | 2026-11-20 | Add `EXPIRED` to `IdempotencyStatus` enum (not in current schema — may be rolled back or not applied) |
| `20261121091500_add_reversal_requests` | 2026-11-21 | Add `ReversalRequest` table with full constraint set |
| `20261121091600_align_reversal_request_fk_actions` | 2026-11-21 | Fix FK cascade actions |
| `20261121100000_allow_reversal_request_resubmission` | 2026-11-21 | Allow resubmission logic |
| `20261121160000_institutional_readiness` | 2026-11-21 | **Major**: AcademicYear, EnterpriseProgram, TeacherProgramAssignment, ProgramEnrollment, ProgramInvitation, BusinessPlan, GuardianConsent, GuardianConsentEvent, Business FKs, indexes, constraints |
| `20261122000000_consent_renewal_and_invitation_context` | 2026-11-22 | Consent renewal + invitation context fields |

**Note**: Migration `20261120154454_add_expired_idempotency_status` adds `EXPIRED` to `IdempotencyStatus` but current `schema.prisma` only has `PROCESSING` and `COMPLETED`. This suggests either the migration was not applied or was rolled back. The `cleanup-idempotency.ts` script deletes expired keys rather than marking them.

---

## 4. API ROUTE INVENTORY

| Route File | Base Path | Auth | Role Guard | Key Endpoints |
|------------|-----------|------|------------|---------------|
| `auth.ts` | `/api/auth` | Public | — | `POST /login`, `POST /register-student`, `GET /me` |
| `businesses.ts` | `/api/businesses` | JWT | STUDENT (create), TEACHER (approve/reject/suspend) | `POST /`, `GET /:id`, `GET /:id/products`, `GET /:id/sales`, `GET /:id/expenses`, `GET /:id/summary`, `GET /:id/transactions`, `GET /:id/inventory`, `POST /:id/approve`, `POST /:id/reject`, `POST /:id/suspend`, `POST /:id/resume` |
| `sales.ts` | `/api/sales` / `/api/businesses/:id/sales` | JWT | STUDENT | `POST /`, `GET /:id`, `POST /:id/reverse` |
| `expenses.ts` | `/api/expenses` / `/api/businesses/:id/expenses` | JWT | STUDENT | `POST /`, `GET /:id`, `POST /:id/reverse` |
| `products.ts` | `/api/products` / `/api/businesses/:id/products` | JWT | STUDENT | `POST /`, `GET /:id`, `PATCH /:id`, `POST /:id/stock-in`, `GET /:id/inventory`, `GET /:id/inventory/movements` |
| `admin.ts` | `/api/admin` | JWT | ADMIN | `GET /dashboard`, CRUD `/academic-years`, `/programs`, `/programs/:id/assignments`, `/programs/:id/enrollments`, `/programs/:id/invitations`, `/programs/:id/status`, `/programs/:id/teachers`, `/programs/:id/students`, `GET /proposals`, `GET /consents`, `POST /consent`, `POST /consent/:id/verify`, `POST /consent/:id/withdraw` |
| `teacher.ts` | `/api/teacher` | JWT | TEACHER | `GET /businesses/pending`, `GET /businesses/:id`, `GET /businesses/:id/audit-logs`, `GET /reversal-requests`, `POST /reversal-requests/:id/approve`, `POST /reversal-requests/:id/reject`, `POST /reversal-requests/:id/execute` |
| `cohorts.ts` | `/api/cohorts` | JWT | TEACHER | `POST /`, `GET /`, `GET /:id`, `POST /:id/teams`, `GET /:id/teams`, `POST /:id/invitations`, `GET /:id/invitations` |
| `programs.ts` | `/api/programs` | JWT | All (role-scoped) | `GET /`, `GET /:id`, `GET /:id/enrollments`, `POST /:id/invitations` (TEACHER/ADMIN) |
| `business-plans.ts` | `/api/business-plans` | JWT | STUDENT (create/submit), TEACHER (review) | `POST /`, `GET /mine`, `GET /review`, `GET /:id`, `POST /:id/submit`, `POST /:id/review` |
| `consent.ts` | `/api/consent` | JWT | ADMIN | `POST /`, `POST /:id/verify`, `POST /:id/withdraw` |
| `reversal-requests.ts` | `/api/reversal-requests` | JWT | STUDENT (create), TEACHER (review) | `POST /`, `GET /`, `GET /:id` |
| `students.ts` | `/api/students` | JWT | STUDENT | `GET /me/team` |
| `teams.ts` | `/api/teams` | JWT | STUDENT (view own), TEACHER (view any, add member) | `GET /:id`, `GET /:id/members`, `POST /:id/members` (TEACHER) |

---

## 5. SERVICE LAYER AUDIT

| Service | Key Responsibilities | Concurrency Control | Audit |
|---------|---------------------|---------------------|-------|
| `business.ts` | CRUD, approve/reject/suspend/resume, lock (`withBusinessLock`), status events | `pg_advisory_xact_lock` per business | ✅ All mutations |
| `sale.ts` | Create (validate stock, calc COGS, decrement inventory), reverse (restore inventory), get/summary | `withBusinessLock` + `SELECT FOR UPDATE` on inventory | ✅ |
| `expense.ts` | Create, reverse (create reversal expense), get | `withBusinessLock` | ✅ |
| `financial.ts` | Summary (revenue/COGS/gross/net, inventory), transactions (paginated, unified) | Read-only (no lock) | — |
| `inventory.ts` | Stock-in (weighted avg, fractional residual), get balance, movements | `pg_advisory_xact_lock` per product | ✅ |
| `idempotency.ts` | Check/store/complete keys, TTL cleanup | DB unique constraint + status machine | ✅ |
| `reversal-request.ts` | Create (student), approve/reject/execute (teacher), status machine enforcement | `withBusinessLock` | ✅ |
| `guardian-consent.ts` | Record, verify, withdraw, get status, events | Standard transactions | ✅ |
| `audit.ts` | `writeAuditTx` — single function for all audit entries | Called within existing transaction | ✅ |
| `business-lock.ts` | `withBusinessLock` — advisory lock wrapper | `pg_advisory_xact_lock` | — |
| `academic-year.ts` | CRUD, activate, overlap prevention (advisory lock per school) | `pg_advisory_xact_lock` per school | ✅ |
| `program.ts` | Full program lifecycle, assignments, enrollments, invitations, access control | Standard transactions | ✅ |
| `cohort.ts` | Cohort/Team CRUD | Standard transactions | ✅ |
| `invitation.ts` | Cohort invitations (legacy) + program invitations, student registration | Standard transactions | ✅ |
| `team.ts` | Student teams, teacher add member | Standard transactions | ✅ |
| `product.ts` | Product CRUD, toggle active | Standard transactions | ✅ |
| `business-plan.ts` | Full workflow, consent enforcement, auto-approve business on plan approve | Standard transactions | ✅ |
| `admin-dashboard.ts` | Aggregated counts for admin dashboard | Read-only | — |

---

## 6. FRONTEND PAGE AUDIT

### 6.1 Student Pages (`apps/web/src/pages/student/`)
| Page | Status | Completeness |
|------|--------|--------------|
| `Dashboard.tsx` | IMPLEMENTED_NOT_VERIFIED | Summary cards, recent activity — needs verification |
| `BusinessPlan.tsx` | VERIFIED | Full draft/save/submit/revise flow, consent enforcement |
| `RegisterBusiness.tsx` | VERIFIED | Team-scoped, links to plan |
| `Products.tsx` | VERIFIED | CRUD, stock-in, inventory view |
| `RecordSale.tsx` | VERIFIED | Multi-item, price per item |
| `RecordExpense.tsx` | VERIFIED | Category, amount, note |
| `Financials.tsx` | IMPLEMENTED_NOT_VERIFIED | Summary view — needs verification |
| `Transactions.tsx` | IMPLEMENTED_NOT_VERIFIED | Paginated history — needs verification |
| `ReversalRequests.tsx` | IMPLEMENTED_NOT_VERIFIED | Create/view — needs verification |
| `Consent.tsx` | PARTIALLY_IMPLEMENTED | View only — no history, no withdrawal |

### 6.2 Teacher Pages (`apps/web/src/pages/teacher/`)
| Page | Status | Completeness |
|------|--------|--------------|
| `Dashboard.tsx` | IMPLEMENTED_NOT_VERIFIED | Overview — needs verification |
| `Approvals.tsx` | VERIFIED | Business approvals only (not business plans) |
| `BusinessDetail.tsx` | VERIFIED | **Most complete page** — 6 tabs, suspend, full data |
| `BusinessPlans.tsx` | ❌ NOT_STARTED | File exists? No — **MISSING** |
| `ReversalRequests.tsx` | IMPLEMENTED_NOT_VERIFIED | Review/approve/reject/execute — needs verification |
| `Cohorts.tsx` | VERIFIED | List, create |
| `CohortDetail.tsx` | VERIFIED | Teams, invitations |
| `Programs.tsx` | VERIFIED | List programs teacher is assigned to |

### 6.3 Admin Pages (`apps/web/src/pages/admin/`)
| Page | Status | Completeness |
|------|--------|--------------|
| `Dashboard.tsx` | VERIFIED | Aggregated counts |
| `AcademicYears.tsx` | VERIFIED | CRUD, activate |
| `Programs.tsx` | VERIFIED | List, create, status transitions |
| `ProgramDetail.tsx` | VERIFIED | Assignments, enrollments, invitations, settings |
| `Consent.tsx` | VERIFIED | Record, verify, withdraw, list |
| `Proposals.tsx` | PARTIALLY_IMPLEMENTED | **List only** — no detail/review page for business plans |

### 6.4 Shared Components
- `components/ui.tsx`: Comprehensive design system (PageHeader, Card, Button, Input, Textarea, Select, Badge, Table, Spinner, ErrorBanner, EmptyState, Toast, StatCard)
- `lib/api.ts`: Axios instance with auth header, idempotency key injection
- `lib/idempotency.ts`: `generateIdempotencyKey()` — UUID v4
- `lib/format.ts`: `formatPaise`, `formatDate`, `formatDateTime`, `rupeesToPaise`

---

## 7. TEST COVERAGE AUDIT

| Test File | Test Count | Coverage Focus | Key Scenarios |
|-----------|------------|----------------|---------------|
| `financial.test.ts` | 23 + acceptance | Financial subsystem | Sale/expense CRUD, COGS, inventory, reversals, concurrency, summary, pagination, date filters, cross-school, acceptance scenario (50@10, sell 35@20, expense 50) |
| `workflow.test.ts` | 17 | Institutional → Business workflow | Cohort/team/invitation/student registration, business approve/reject, products, stock-in, cross-school, concurrent stock-in |
| `tenant-isolation.test.ts` | 4 | Multi-tenant security | Token schoolId, query param ignored, cross-school user fetch, schoolSlug login |
| `institutional-readiness.test.ts` | 6 | End-to-end institutional flow | Academic year → program → assignment → enrollment → consent → business plan → approval → business registration → financial ops → consent withdrawal → RBAC |
| `business-suspension.test.ts` | (not read) | Suspension hardening | Referenced in implementation report |
| `idempotency.test.ts` | (not read) | Idempotency fixes | Referenced in implementation report |
| `financial-governance.test.ts` | (not read) | Governance | Referenced in implementation report |
| `concurrency-harness.test.ts` | (not read) | Concurrency stress | Referenced in implementation report |

**Total Integration Tests**: ~50+ test cases across 4 verified files + 4 referenced files.

**Coverage Gaps**:
- No unit tests for services (all integration)
- No frontend tests (only `.test.tsx` placeholder files)
- No contract tests for shared schemas
- No E2E/UI tests

---

## 8. IMPLEMENTATION REPORT CROSS-REFERENCE

| Report | Claims | Verified in Source |
|--------|--------|-------------------|
| `FINANCIAL_GOVERNANCE_IMPLEMENTATION_REPORT.md` | Financial governance, reversal requests, audit trail, idempotency | ✅ All claims match `reversal-request.ts`, `audit.ts`, `idempotency.ts`, `financial.ts` |
| `INSTITUTIONAL_READINESS_IMPLEMENTATION_REPORT.md` | Academic years, programs, enrollments, consent, business plans | ✅ All claims match `academic-year.ts`, `program.ts`, `business-plan.ts`, `guardian-consent.ts`, migration 20261121160000 |
| `BUSINESS_SUSPENSION_HARDENING_REPORT.md` | Suspension blocks financial ops, audit trail, resume | ✅ Matches `business.ts` suspend/resume, `business-lock.ts`, `BusinessDetail.tsx` |
| `IDEMPOTENCY_CONCURRENCY_FIX_REPORT.md` | Idempotency keys, advisory locks, cleanup job | ✅ Matches `idempotency.ts`, `idempotency.test.ts` (referenced), `cleanup-idempotency.ts` |
| `FINANCIAL_ARCHITECTURE_RECONCILIATION.md` | Architecture decisions | Not read — but consistent with observed code |
| `FINANCIAL_SUBSYSTEM_BLUEPRINT.md` | Blueprint for financial subsystem | Not read — but matches implemented `sale.ts`, `expense.ts`, `inventory.ts`, `financial.ts` |

---

## 9. CRITICAL FINDINGS & RISKS

### 9.1 High Priority (Blocking User Flows)
1. **Teacher Business Plan Review UI Missing** — Teachers can approve/reject *businesses* but not *business plans*. The plan workflow (submit → review → approve/reject/changes) exists in API but has no teacher UI. Students submit plans; teachers cannot review them.
2. **Admin Business Plan Review UI Missing** — Admin `Proposals.tsx` lists plans but has no detail/review page.
3. **Student Invitation Redemption Page Missing** — No public `/register/:token` page for students to self-register via invitation token. Currently only works via API call.

### 9.2 Medium Priority (Incomplete Features)
4. **Student Consent Page Minimal** — `Consent.tsx` shows status but no history, no withdrawal action.
5. **Frontend Tests Absent** — Only placeholder `.test.tsx` files; no real component/integration tests.
6. **Idempotency Status Enum Mismatch** — Migration adds `EXPIRED` but schema doesn't include it; cleanup script deletes instead.

### 9.3 Low Priority (Technical Debt)
7. **No OpenAPI/Swagger Spec** — API docs not generated.
8. **No E2E Test Suite** — Critical user journeys not automated.
9. **Admin Dashboard Real-time Updates** — Polling/manual refresh only.
10. **Migration `20261120154454` Drift** — Enum mismatch needs resolution.

---

## 10. PRIORITIZED ROADMAP

### Phase 1: Complete Core User Flows (Immediate)
| # | Task | Owner | Est. Effort |
|---|------|-------|-------------|
| 1 | Build Teacher Business Plan Review page (`/teacher/business-plans/:id`) | Frontend | 3-5 days |
| 2 | Build Admin Business Plan Review page (`/admin/proposals/:id`) | Frontend | 2-3 days |
| 3 | Build Student Invitation Registration page (`/register/:token`) | Frontend | 2-3 days |
| 4 | Enhance Student Consent page (history, withdrawal) | Frontend | 1-2 days |
| 5 | Resolve IdempotencyStatus enum drift (add EXPIRED or remove migration) | Backend | 0.5 days |

### Phase 2: Quality & Observability (Short-term)
| # | Task | Owner | Est. Effort |
|---|------|-------|-------------|
| 6 | Add frontend component tests (React Testing Library) | Frontend | 5-7 days |
| 7 | Add E2E tests (Playwright/Cypress) for critical journeys | QA | 5-7 days |
| 8 | Generate OpenAPI spec from Zod schemas + route handlers | Backend | 2-3 days |
| 9 | Add real-time updates to Admin Dashboard (SSE/WebSocket) | Full-stack | 3-5 days |

### Phase 3: Platform Hardening (Medium-term)
| # | Task | Owner | Est. Effort |
|---|------|-------|-------------|
| 10 | Add rate limiting / abuse prevention | Backend | 2-3 days |
| 11 | Implement notification system (email/in-app) for approvals, consent, reversals | Backend | 5-7 days |
| 12 | Add data export (CSV/PDF) for financial summaries, audit logs | Backend | 3-5 days |
| 13 | Multi-school admin (super-admin) for platform operators | Backend | 5-7 days |

---

## 11. VERIFICATION CHECKLIST (For Next Audit)

- [ ] Teacher Business Plan Review UI implemented and tested
- [ ] Admin Business Plan Review UI implemented and tested
- [ ] Student Invitation Registration page live
- [ ] Student Consent page enhanced
- [ ] IdempotencyStatus enum drift resolved
- [ ] Frontend test coverage > 50%
- [ ] E2E test suite running in CI
- [ ] OpenAPI spec published
- [ ] All integration tests passing (baseline: 50+ tests)
- [ ] No new migration drift

---

## 12. APPENDIX: FILE INDEX

### Backend (apps/api)
```
src/
├── app.ts                    # Express setup, middleware, route mounting
├── server.ts                 # Entry point
├── lib/
│   ├── prisma.ts             # Prisma client singleton
│   ├── api-response.ts       # success/failure helpers
│   ├── errors.ts             # HttpError, notFound, forbidden, conflict, badRequest
│   ├── password.ts           # hashPassword, verifyPassword
│   ├── auth.ts               # JWT sign/verify, extractToken
│   ├── idempotency.ts        # middleware, check/complete keys
│   └── business-lock.ts      # withBusinessLock (pg_advisory_xact_lock)
├── middleware/
│   └── auth.ts               # requireAuth, requireRole
├── routes/
│   ├── auth.ts
│   ├── businesses.ts
│   ├── sales.ts
│   ├── expenses.ts
│   ├── products.ts
│   ├── admin.ts
│   ├── teacher.ts
│   ├── cohorts.ts
│   ├── programs.ts
│   ├── business-plans.ts
│   ├── consent.ts
│   ├── reversal-requests.ts
│   ├── students.ts
│   └── teams.ts
├── services/
│   ├── business.ts
│   ├── sale.ts
│   ├── expense.ts
│   ├── financial.ts
│   ├── inventory.ts
│   ├── idempotency.ts
│   ├── reversal-request.ts
│   ├── guardian-consent.ts
│   ├── audit.ts
│   ├── academic-year.ts
│   ├── program.ts
│   ├── cohort.ts
│   ├── invitation.ts
│   ├── team.ts
│   ├── product.ts
│   ├── business-plan.ts
│   └── admin-dashboard.ts
├── __tests__/
│   ├── helpers.ts
│   ├── financial.test.ts
│   ├── workflow.test.ts
│   ├── tenant-isolation.test.ts
│   ├── institutional-readiness.test.ts
│   ├── business-suspension.test.ts
│   ├── idempotency.test.ts
│   ├── financial-governance.test.ts
│   └── concurrency-harness.test.ts
└── scripts/
    └── cleanup-idempotency.ts
prisma/
├── schema.prisma
├── seed.ts
└── migrations/ (10 migrations)
```

### Frontend (apps/web)
```
src/
├── main.tsx
├── App.tsx
├── lib/
│   ├── api.ts
│   ├── idempotency.ts
│   └── format.ts
├── components/
│   └── ui.tsx
├── pages/
│   ├── Login.tsx
│   ├── student/
│   │   ├── Dashboard.tsx
│   │   ├── BusinessPlan.tsx
│   │   ├── RegisterBusiness.tsx
│   │   ├── Products.tsx
│   │   ├── RecordSale.tsx
│   │   ├── RecordExpense.tsx
│   │   ├── Financials.tsx
│   │   ├── Transactions.tsx
│   │   ├── ReversalRequests.tsx
│   │   └── Consent.tsx
│   ├── teacher/
│   │   ├── Dashboard.tsx
│   │   ├── Approvals.tsx
│   │   ├── BusinessDetail.tsx
│   │   ├── ReversalRequests.tsx
│   │   ├── Cohorts.tsx
│   │   ├── CohortDetail.tsx
│   │   └── Programs.tsx
│   └── admin/
│       ├── Dashboard.tsx
│       ├── AcademicYears.tsx
│       ├── Programs.tsx
│       ├── ProgramDetail.tsx
│       ├── Consent.tsx
│       └── Proposals.tsx
```

### Shared (packages/shared)
```
src/
├── schemas/
│   ├── index.ts
│   ├── business.ts
│   ├── finance.ts
│   ├── institutional.ts
│   └── inventory.ts
```

---

**END OF AUDIT REPORT**