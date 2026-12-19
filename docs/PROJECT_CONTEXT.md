# Biznovia — Project Context

> **Full technical reference:** `YOUTHBIZ_COMPREHENSIVE_TECHNICAL_AUDIT.md` (audited 2026-11-29, under the previous YouthBiz name).
> This document is a lean working context. Do not duplicate the audit here.

---

## 1. Product Definition

Biznovia (formerly Biznovia, originally YouthBiz) is a supervised digital platform for school entrepreneurship programs. Students design products, manage inventory, record sales and expenses, and pitch pop-up businesses. Teachers and institution admins provide oversight, governance, and approval workflows. The scope is fixed; do not redefine the business model.

---

## 2. Technology Architecture

**Confirmed from source code.**

| Layer | Technology |
|---|---|
| Package manager | pnpm 12.21.0 (monorepo) |
| Workspace members | `apps/api`, `apps/web`, `packages/shared` |
| Backend | Express 5.3.0, TypeScript ~6.0.3, Node.js |
| ORM | Prisma 6.19.3 → PostgreSQL |
| Frontend | React 19.3.1, Vite 8.3.6, React Router 7.18.5, Tailwind CSS 4.3.5 |
| Shared validation | Zod 4.6.7 (`packages/shared`) |
| Test runner | Vitest 5.1.0 (both apps) |
| API dev entry | `tsx watch src/server.ts` (port 5000) |
| Frontend dev entry | `vite` |

Root `package.json` does **not** have a workspace-level `test` script — each app runs its own `vitest run`.

---

## 3. User Roles

**Confirmed from source code.**

| Role | Scope |
|---|---|
| `ADMIN` | Institution-wide: academic years, programs, enrollments, teacher assignments, consent management, business plan review queue |
| `TEACHER` | Assigned programs: business approvals, reversal request review, cohort/team management |
| `STUDENT` | Own business: registration, products, sales, expenses, financials, reversal requests, business plan, consent |

All users belong to a `School` (`schoolId`). Data access is tenant-scoped. Suspended users (`UserStatus.SUSPENDED`) receive 401 on all requests.

---

## 4. Major Existing Modules

**Confirmed from source code (route and service files).**

| Module | Routes file | Service file(s) |
|---|---|---|
| Authentication | `auth.ts` | `jwt.ts`, `password.ts` |
| Admin dashboard | `admin.ts` | `admin-dashboard.ts` |
| Academic years | `admin.ts` | `academic-year.ts` |
| Programs | `programs.ts`, `admin.ts` | `program.ts` |
| Teacher assignments & enrollments | `programs.ts` | `program.ts` |
| Cohorts & teams | `cohorts.ts`, `teams.ts` | `cohort.ts`, `team.ts` |
| Invitations | `programs.ts` | `invitation.ts` |
| Business registration & lifecycle | `businesses.ts` | `business.ts`, `business-lock.ts` |
| Products & inventory | `products.ts` | `product.ts`, `inventory.ts` |
| Sales | `sales.ts` | `sale.ts` |
| Expenses | `expenses.ts` | `expense.ts` |
| Financial summaries | `students.ts`, `businesses.ts` | `financial.ts` |
| Business plans | `business-plans.ts` | `business-plan.ts` |
| Guardian consent | `consent.ts` | `guardian-consent.ts` |
| Reversal requests | `reversal-requests.ts` | `reversal-request.ts` |
| Idempotency | (middleware) | `idempotency.ts` |
| Concurrency locking | (used in services) | `business-lock.ts` |
| Audit logging | (used in services) | `audit.ts` |

**Frontend pages confirmed from file listing:**
Admin: Dashboard, AcademicYears, Programs, ProgramDetail, Proposals, Consent.
Teacher: Dashboard, Programs, Approvals, ReversalRequests, Cohorts, CohortDetail, BusinessPlans, BusinessDetail.
Student: Dashboard, RegisterBusiness, BusinessPlan, Consent, Products, RecordSale, RecordExpense, Financials, Transactions, ReversalRequests.

---

## 5. Important Business Rules

**Reported by audit; treat as implemented unless a test or code reading contradicts.**

- One active academic year at a time.
- Business status flow: `PENDING → APPROVED | REJECTED`; `APPROVED → SUSPENDED`. Suspended businesses block new sales, expenses, and stock-ins; existing history and reversal requests remain accessible.
- Business plan flow: `DRAFT → SUBMITTED → APPROVED | CHANGES_REQUESTED | REJECTED`; `CHANGES_REQUESTED → SUBMITTED` (resubmit).
- Guardian consent flow: `RECORDED → VERIFIED | WITHDRAWN`. Verification method must be one of: `GUARDIAN_CALL`, `IN_PERSON`, `ELECTRONIC_DECLARATION`, `DOCUMENT_REVIEW`, `OTHER`.
- Invitation tokens expire after 72 hours.
- All monetary values stored as **integer paise** (1/100 rupee). Never use floating-point arithmetic for financial calculations.
- Inventory uses weighted-average costing (confirmed by audit and `FINANCIAL_SUBSYSTEM_BLUEPRINT.md`).
- Idempotency keys are required on write operations to prevent duplicate submissions.
- Optimistic/pessimistic locking (`business-lock.ts`) protects concurrent financial operations.
- Audit log entries are written for significant state changes.

---

## 6. Financial and Security Constraints

**Confirmed from source code.**

- Currency: INR, stored in paise (integers). Frontend formats via `Intl.NumberFormat("en-IN", { currency: "INR" })`.
- JWT authentication; 24-hour expiry; minimum 32-character secret enforced at startup.
- Passwords hashed with bcryptjs, 10 salt rounds.
- Tenant isolation: every query must be scoped to the user's `schoolId`.
- Do not alter financial calculation logic without a written justification and test coverage.

**Known security gaps (reported by audit; not production-ready):**
- JWT stored in `localStorage` (XSS-vulnerable; no HttpOnly cookie).
- No refresh token rotation.
- No rate limiting on auth endpoints.
- No CSRF protection.
- Dev `.env` committed to repo with database password and JWT secret.
- Demo credentials hardcoded in `Login.tsx`.

These are pre-MVP accepted risks, not tasks to fix immediately unless prioritised.

---

## 7. Current Known Technical Concerns

**Reported by audit.**

- No OpenAPI / Swagger documentation.
- No CI/CD pipeline or Dockerfile observed in the repository root.
- No HTTPS/TLS or reverse-proxy configuration.
- Some route and service files were truncated during audit inspection; full coverage could not be verified.
- Frontend error boundaries: not clearly observed.
- Root `package.json` `test` script exits with error 1 (each workspace must be tested independently).

**Noted discrepancy:** The audit counts 18 API test files; the `__tests__` directory contains 19 entries, of which one (`helpers.ts`) is a shared test utility, not a test suite. The count is consistent.

---

## 8. Development Priorities

In order:

1. Preserve existing backend architecture and financial integrity.
2. Avoid unnecessary rewrites.
3. Improve frontend quality and usability.
4. Complete missing or unverified functionality.
5. Verify real end-to-end user workflows.
6. Build toward a reliable MVP.

Do not replace technology or architecture without a concrete reason and explicit trade-off analysis.

---

## 9. Unverified Assumptions

The following are reported by the audit or inferred, but have not been independently re-verified against running code or a live database:

- Test counts (167 API, 12 Web) reflect the state at the audit date (2026-11-29); current status is unknown without running the suites.
- Weighted-average costing is described in `FINANCIAL_SUBSYSTEM_BLUEPRINT.md` but the exact implementation in `inventory.ts` and `sale.ts` has not been line-by-line confirmed.
- The `packages/shared` Zod schemas are consumed by both backend and frontend, but schema-to-route binding completeness is unverified.
- The `YOUTHBIZ_INSTITUTIONAL_WORKFLOW_CONTRACT_AUDIT.md` and `YOUTHBIZ_COMPREHENSIVE_BASELINE_AUDIT.md` contain additional historical context not incorporated here.
- Teacher-scoped data isolation (teacher only sees their assigned programs' data) is assumed from role middleware but not traced through every service query.
- Student invitation and self-registration flow completeness is unverified end-to-end.
- The `.docx` file in `documentation/` has not been read; it may contain product requirements not reflected here.
