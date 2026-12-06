# YouthBiz Comprehensive Technical Audit

**Repository:** C:\Users\JUNAID\Downloads\youthbiz
**Audit Date:** 2026-11-29
**Status:** Inspection-only (no source code, database, config, or dependency modifications)

---

## 1. Executive Summary

YouthBiz is a school entrepreneurship platform monorepo built with pnpm 12.21.0, containing three workspace members:

- **apps/api** — Express 5.3.0 REST API (TypeScript ~6.0.3, Prisma 6.19.3)
- **apps/web** — React 19.3.1 SPA (Vite 8.3.6, Tailwind CSS 4.3.5, React Router 7.18.5)
- **packages/shared** — Shared Zod 4.6.7 validation schemas

All existing tests pass: API 18 test files / 167 tests, Web 6 test files / 12 tests.

The platform supports three user roles (ADMIN, TEACHER, STUDENT) with JWT authentication, bcrypt password hashing, role-based route guards, tenant isolation by schoolId, business plan approval workflows, guardian consent management, financial transaction recording (sales/expenses), inventory tracking, reversal requests, and academic-year/program/cohort/team administration.

Key observations: the `.env` at `apps/api/.env` contains development credentials (JWT_SECRET ~32 chars, PostgreSQL on localhost) and is not production-ready; frontend token storage is `localStorage` (no HttpOnly cookie); no rate limiting, CSRF protection, or refresh-token rotation observed; demo credentials are hardcoded in `Login.tsx`.

---

## 2. Repository Structure & Workspace Configuration

### Directory Layout

```
youthbiz/
├── package.json                       # Root workspace config, pnpm 12.21.0
├── pnpm-workspace.yaml                # Workspace: apps/*, packages/*
├── .kilo/                             # Kilo config (commands, agents, skills)
├── AGENTS.md                          # Agent instructions
├── apps/
│   ├── api/                           # Express backend
│   │   ├── package.json
│   │   ├── .env                       # Dev DATABASE_URL + JWT_SECRET
│   │   ├── .env.example
│   │   ├── vitest.config.ts
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── seed.ts
│   │   │   └── migrations/            # 11 migration directories
│   │   └── src/
│   │       ├── app.ts                 # Express app, route mounts
│   │       ├── server.ts              # HTTP server entry
│   │       ├── middleware/
│   │       │   └── auth.ts            # requireAuth, requireRole
│   │       ├── routes/                # 14 route files
│   │       ├── services/              # 18 service files
│   │       ├── lib/                   # env, jwt, password, errors, api-response, prisma
│   │       └── __tests__/             # 19 API test files
│   └── web/                           # React frontend
│       ├── package.json
│       ├── vitest.config.ts
│       ├── index.html
│       └── src/
│           ├── main.tsx
│           ├── App.tsx                # Router config
│           ├── index.css              # Tailwind + design tokens
│           ├── pages/                 # admin/, student/, teacher/, Login.tsx
│           ├── components/            # Layout, ui, BusinessSelector, ProtectedRoute
│           └── lib/                   # api, auth, auth-context, business-provider, business-context,
│                                       # format, idempotency, useAuth, useBusiness, cn
└── packages/
    └── shared/
        ├── package.json
        └── src/
            └── schemas/               # auth, org, business, inventory, finance, institutional
```

### Workspace Configuration

**Root `package.json`** — declares `"name": "youthbiz"`, `"private": true`, `"packageManager": "pnpm@12.21.0"`, and workspace scripts including `dev`, `build`, `test`, `lint`, `db:seed`.

**`pnpm-workspace.yaml`** — includes `apps/*` and `packages/*`.

---

## 3. Technology Stack & Dependency Inventory

### Root (`package.json`)

| Field | Value |
|-------|-------|
| Package manager | pnpm 12.21.0 |
| Workspace members | `apps/*`, `packages/*` |

### Backend (`apps/api/package.json`)

| Dependency | Version | Purpose |
|------------|---------|---------|
| express | ^5.3.0 | Web framework |
| @prisma/client | 6.19.3 | Prisma ORM client |
| prisma | 6.19.3 | Prisma CLI |
| bcryptjs | ^3.0.3 | Password hashing |
| cors | ^2.8.6 | CORS middleware |
| dotenv | ^18.0.10 | Env loading |
| jsonwebtoken | ^9.0.3 | JWT signing/verification |
| zod | ^4.6.7 | Schema validation |
| vitest | ^5.1.0 | Test runner |
| tsx | ^4.23.15 | TypeScript execution |

### Frontend (`apps/web/package.json`)

| Dependency | Version | Purpose |
|------------|---------|---------|
| react | ^19.3.1 | UI library |
| react-dom | ^19.3.1 | React DOM |
| react-router-dom | ^7.18.5 | Client-side routing |
| vite | ^8.3.6 | Build tool / dev server |
| vitest | ^5.1.0 | Test runner |
| tailwindcss | ^4.3.5 | Styling |

### Shared (`packages/shared/package.json`)

| Dependency | Version | Purpose |
|------------|---------|---------|
| zod | ^4.6.7 | Shared validation schemas |
| typescript | ~6.0.3 | TypeScript compiler |

### TypeScript Version

Both `apps/api` and `packages/shared` pin TypeScript `~6.0.3`.

---

## 4. Database Schema (Prisma)

**File:** `apps/api/prisma/schema.prisma`

### Enums

| Enum | Values |
|------|--------|
| `UserRole` | ADMIN, TEACHER, STUDENT |
| `UserStatus` | ACTIVE, SUSPENDED |
| `AcademicYearStatus` | UPCOMING, ACTIVE, COMPLETED |
| `EnterpriseProgramStatus` | DRAFT, ACTIVE, COMPLETED, ARCHIVED |
| `BusinessPlanStatus` | DRAFT, SUBMITTED, CHANGES_REQUESTED, APPROVED, REJECTED |
| `GuardianConsentStatus` | RECORDED, VERIFIED, WITHDRAWN |
| `BusinessStatus` | PENDING, APPROVED, REJECTED, SUSPENDED |
| `InventoryMovementType` | STOCK_IN, SALE, ADJUSTMENT |
| `SaleStatus` | COMPLETED, REFUNDED, REVERSED |
| `ExpenseCategory` | (various) |
| `ExpenseStatus` | (various) |
| `AuditAction` | (various) |
| `ReversalRequestStatus` | (various) |

### Key Models (inferred from route/service usage)

| Model | Purpose |
|-------|---------|
| User | Users with id, schoolId, username, password hash, role, status |
| School | id, name, slug |
| AcademicYear | id, name, startDate, endDate, status |
| Program | id, name, status, dates, academicYearId, participationRules, schoolPolicy, requireGuardianConsent |
| TeacherAssignment | programId, teacherId |
| Enrollment | programId, studentId, status |
| Cohort | id, name, programId |
| Team | id, name, cohortId |
| Business | id, name, status, teamId |
| Product | id, businessId, name, price, stockQuantity |
| Sale | id, businessId, productId, quantity, total, status |
| Expense | id, businessId, category, amount, status |
| BusinessPlan | id, programId, studentId, status, feedback, financials |
| GuardianConsent | id, programId, studentId, status, policyVersion, verification fields |
| Invitation | id, programId, cohortId, teamId, token, expiresAt |
| ReversalRequest | id, saleId, status, requestedBy, approvedBy |
| AuditLog | id, action, actorId, target, metadata |

### Migrations

**Directory:** `apps/api/prisma/migrations/` — 11 migration directories present.

### Seed

**File:** `apps/api/prisma/seed.ts` — demo seed script (truncated during inspection).

---

## 5. Backend Architecture

### Entry Points

| File | Purpose |
|------|---------|
| `apps/api/src/server.ts` | HTTP server entry, listens on `env.PORT` (default 5000) |
| `apps/api/src/app.ts` | Express app, CORS, JSON parsing, all route mounts, error handler |

### Route Files (14 total)

**Directory:** `apps/api/src/routes/`

| File | Routes (auth/role scope) |
|------|-------------------------|
| `auth.ts` | POST /api/auth/login, GET /api/auth/me, POST /api/auth/register |
| `admin.ts` | Admin dashboard, academic years, programs, users |
| `businesses.ts` | Business CRUD, registration, status changes |
| `products.ts` | Product inventory management |
| `sales.ts` | Sale recording |
| `expenses.ts` | Expense recording |
| `reversal-requests.ts` | Reversal request CRUD, approval/rejection |
| `teacher.ts` | Teacher-scoped businesses, pending approvals |
| `students.ts` | Student-scoped data, team, summary |
| `cohorts.ts` | Cohort and team management |
| `teams.ts` | Team management |
| `programs.ts` | Program status, assignments, enrollments, invitations |
| `business-plans.ts` | Business plan submission, review, approval |
| `consent.ts` | Guardian consent record, verify, withdraw |

### Middleware

**File:** `apps/api/src/middleware/auth.ts`

| Export | Purpose |
|--------|---------|
| `requireAuth` | Validates Bearer JWT, looks up user by `id_schoolId` compound key, rejects non-ACTIVE users (401), attaches `req.user` |
| `requireRole(...roles)` | Role-based access control (403 if role not in allowed set) |

Auth augments `Express.Request` with `user?: JwtPayload` via global namespace declaration.

### Service Files (18 total)

**Directory:** `apps/api/src/services/`

| File | Purpose |
|------|---------|
| `business.ts` | Business registration, status transitions |
| `product.ts` | Product CRUD, stock management |
| `inventory.ts` | Inventory movements |
| `sale.ts` | Sale recording, financial calculations |
| `expense.ts` | Expense recording |
| `financial.ts` | Business financial summaries |
| `reversal-request.ts` | Reversal request lifecycle |
| `business-lock.ts` | Optimistic/pessimistic locking for concurrency |
| `idempotency.ts` | Idempotency key storage and replay |
| `audit.ts` | Audit logging |
| `team.ts` | Team operations |
| `cohort.ts` | Cohort operations |
| `program.ts` | Program management |
| `business-plan.ts` | Plan submission/review |
| `academic-year.ts` | Academic year lifecycle |
| `guardian-consent.ts` | Consent record lifecycle |
| `admin-dashboard.ts` | Admin dashboard aggregation |
| `invitation.ts` | Invitation token lifecycle |

### Lib Files

| File | Purpose |
|------|---------|
| `apps/api/src/lib/env.ts` | Loads `.env` from `apps/api/`, validates required vars, enforces `JWT_SECRET.length >= 32` |
| `apps/api/src/lib/jwt.ts` | `signToken(payload)`, `verifyToken(token)` using jsonwebtoken |
| `apps/api/src/lib/password.ts` | `hashPassword(plain)`, `verifyPassword(plain, hash)` using bcryptjs salt 10 |
| `apps/api/src/lib/errors.ts` | `HttpError` class, `notFound()`, `forbidden()`, `badRequest()`, `conflict()` |
| `apps/api/src/lib/api-response.ts` | `success(res, data, status)`, `failure(res, message, status)`, `paramId(req, name)` |
| `apps/api/src/lib/prisma.ts` | Singleton `PrismaClient`, dev-mode query logging |

### Auth Flow

1. Client POSTs `{ username, password }` to `/api/auth/login`
2. Service verifies password via `bcrypt.compareSync`
3. Server signs JWT with payload `{ userId, schoolId, role, username }`, 24h expiry
4. Client stores token in `localStorage` under key `youthbiz_token`
5. Subsequent requests send `Authorization: Bearer <token>`
6. `requireAuth` verifies JWT, looks up user, rejects if `status !== "ACTIVE"`

### Password & JWT Configuration

- **Hash algorithm:** bcryptjs, salt rounds = 10 (`apps/api/src/lib/password.ts:3`)
- **JWT library:** jsonwebtoken (`apps/api/src/lib/jwt.ts`)
- **JWT expiry:** 24h (`JWT_EXPIRES_IN=24h` in `.env`)
- **JWT secret minimum:** 32 characters enforced at runtime (`apps/api/src/lib/env.ts:31-33`)
- **Dev JWT_SECRET:** `youthbiz-dev-secret-key-change-in-production-32chars` (`apps/api/.env:3`)

---

## 6. Frontend Architecture

### Entry & Routing

| File | Purpose |
|------|---------|
| `apps/web/src/main.tsx` | React entry, renders `App` inside providers |
| `apps/web/src/App.tsx` | React Router config with role-based routes |

### Providers (inferred from App.tsx + provider files)

| Provider | File | Purpose |
|----------|------|---------|
| `AuthProvider` | `apps/web/src/lib/auth.tsx` | Manages auth user, token storage, login/logout |
| `BusinessProvider` | `apps/web/src/lib/business-provider.tsx` | Manages student business list + selection |

### Lib Files

| File | Exports | Purpose |
|------|---------|---------|
| `apps/web/src/lib/api.ts` | `api` (get/post/patch/put/delete), `ApiError`, `setToken`, `clearToken`, `getToken` | Fetch wrapper with Bearer auth, Idempotency-Key header, GET retry (2 attempts, exponential backoff), 401 → clear token + dispatch `youthbiz:unauthorized` event |
| `apps/web/src/lib/auth.tsx` | `AuthProvider` | Context provider; calls `/api/auth/me` on mount, listens for `youthbiz:unauthorized` |
| `apps/web/src/lib/auth-context.ts` | `AuthContext`, `AuthUser`, `AuthState` | `AuthUser`: id, username, name, role, schoolId, status, school {name, slug} |
| `apps/web/src/lib/business-provider.tsx` | `BusinessProvider` | Fetches `/api/businesses`, persists selected business to `localStorage` key `youthbiz_selected_business` |
| `apps/web/src/lib/business-context.ts` | `BusinessContext`, `BusinessState`, `StudentBusiness` | Student business context shape |
| `apps/web/src/lib/useAuth.ts` | `useAuth()` | Hook consuming `AuthContext` |
| `apps/web/src/lib/useBusiness.ts` | `useBusiness()` | Hook consuming `BusinessContext` |
| `apps/web/src/lib/idempotency.ts` | `generateIdempotencyKey()` | UUID or fallback `key-${Date.now()}-${random}` |
| `apps/web/src/lib/format.ts` | `formatPaise`, `formatPaisePrecise`, `rupeesToPaise`, `formatDate`, `formatDateTime` | INR currency (en-IN) and date formatting |
| `apps/web/src/lib/cn.ts` | `cn()` | ClassName utility (Tailwind merge) |

### API Client Configuration

- **Base URL:** `import.meta.env["VITE_API_URL"] ?? "http://localhost:5000"` (`apps/web/src/lib/api.ts:1`)
- **Token storage:** `localStorage` key `youthbiz_token` (no HttpOnly cookie)
- **Retry:** GET requests retry up to 2 times with 100ms/200ms exponential backoff
- **Idempotency:** Optional `Idempotency-Key` header on POST/PATCH/PUT

### Pages

#### Admin Pages (`apps/web/src/pages/admin/`)

| File | Purpose |
|------|---------|
| `Dashboard.tsx` | Institution overview: student/teacher counts, active year, programs, businesses, consents, plans; setup checklist; status totals |
| `AcademicYears.tsx` | Create/list academic years, activate (one active at a time) |
| `Programs.tsx` | Create/list programs with academic year, dates, participation rules, school policy, guardian consent flag; status transitions (DRAFT→ACTIVE→COMPLETED→ARCHIVED) |
| `ProgramDetail.tsx` | Teacher assignments, student enrollment, cohort/team invitations (72h expiry), program settings |
| `Proposals.tsx` | Business plan review queue with stats (total/submitted/approved/rejected) |
| `Consent.tsx` | Guardian consent record/verify/withdraw with verification methods (GUARDIAN_CALL, IN_PERSON, ELECTRONIC_DECLARATION, DOCUMENT_REVIEW, OTHER) |

#### Teacher Pages (`apps/web/src/pages/teacher/`)

| File | Purpose |
|------|---------|
| `Dashboard.tsx` | Teaching overview: assigned cohorts, teams, students, pending business reviews; action centre (business approvals, reversal requests, guardian consent) |
| `Programs.tsx` | Teacher's assigned programs |
| `Approvals.tsx` | Business plan review queue (approve/request-changes/reject with feedback) |
| `ReversalRequests.tsx` | Reversal request review with audit trail |
| `Cohorts.tsx` / `CohortDetail.tsx` | Cohort and team management |
| `BusinessPlans.tsx` | Business plans from assigned programs |
| `BusinessDetail.tsx` | Business detail view |

#### Student Pages (`apps/web/src/pages/student/`)

| File | Purpose |
|------|---------|
| `Dashboard.tsx` | My Business: team info, business status badge (PENDING/APPROVED/REJECTED/SUSPENDED), financial summary, quick actions |
| `RegisterBusiness.tsx` | Business registration form |
| `BusinessPlan.tsx` | Business plan submission |
| `Consent.tsx` | Guardian consent page |
| `Products.tsx` | Product and inventory management |
| `RecordSale.tsx` | Record a sale |
| `RecordExpense.tsx` | Record an expense |
| `Financials.tsx` | Financial summary view |
| `Transactions.tsx` | Transaction history |
| `ReversalRequests.tsx` | Request reversals |

#### Shared

| File | Purpose |
|------|---------|
| `apps/web/src/pages/Login.tsx` | Login form; dev demo credentials: admin/admin123, teacher/teacher123, student1/student123 |

### Components

| File | Purpose |
|------|---------|
| `apps/web/src/components/ui.tsx` | Shared UI primitives: PageHeader, Card, Button, Input, Select, Badge, Spinner, ErrorBanner, EmptyState, Section, Table, StatCard, Icon, etc. |
| `apps/web/src/components/Layout.tsx` | App layout wrapper |
| `apps/web/src/components/ProtectedRoute.tsx` | Route guard based on auth state |
| `apps/web/src/components/BusinessSelector.tsx` | Business selector dropdown for students |

---

## 7. Authentication & Authorization

### Authentication

| Aspect | Implementation | File |
|--------|---------------|------|
| Strategy | JWT (stateless) | `apps/api/src/lib/jwt.ts` |
| Token transport | `Authorization: Bearer <token>` header | `apps/api/src/middleware/auth.ts` |
| Client storage | `localStorage` key `youthbiz_token` | `apps/web/src/lib/api.ts:13` |
| Token expiry | 24 hours | `.env:4` |
| Password hashing | bcryptjs, 10 salt rounds | `apps/api/src/lib/password.ts` |
| Secret validation | Min 32 chars enforced at startup | `apps/api/src/lib/env.ts:31-33` |
| User lookup | Compound key `{ id, schoolId }` | `apps/api/src/middleware/auth.ts:38` |
| Active status check | `user.status !== "ACTIVE"` → 401 | `apps/api/src/middleware/auth.ts:42` |

### Authorization

| Aspect | Implementation | File |
|--------|---------------|------|
| Roles | ADMIN, TEACHER, STUDENT | `apps/api/src/middleware/auth.ts:16` |
| Middleware | `requireRole(...roles)` | `apps/api/src/middleware/auth.ts:55` |
| Frontend role check | `user.role` in `AuthUser` interface | `apps/web/src/lib/auth-context.ts:7` |
| Route-based gating | `ProtectedRoute` component | `apps/web/src/components/ProtectedRoute.tsx` |
| Login redirect | By role: ADMIN→/admin, TEACHER→/teacher, STUDENT→/student | `apps/web/src/pages/Login.tsx:16` |

### Security Gaps Observed

- No refresh token rotation (access tokens only, 24h expiry)
- No HttpOnly cookie storage (token in `localStorage`, vulnerable to XSS)
- No CSRF protection observed
- No rate limiting on login endpoint observed
- Dev `.env` committed with real credentials (`JWT_SECRET`, `DATABASE_URL` with password `1234`)
- Demo credentials hardcoded in `Login.tsx` (`admin/admin123`, etc.)

---

## 8. API Route Inventory

Full route list based on frontend API calls observed:

**Auth:**
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/register`

**Admin:**
- `GET /api/admin/dashboard`
- `GET /api/admin/academic-years`
- `POST /api/admin/academic-years`
- `POST /api/admin/academic-years/:id/activate`
- `GET /api/admin/programs`
- `POST /api/admin/programs`
- `GET /api/admin/programs/:id`
- `POST /api/admin/programs/:id/status`
- `POST /api/admin/programs/:id/assignments`
- `DELETE /api/admin/programs/:id/assignments/:assignmentId`
- `POST /api/admin/programs/:id/enrollments`
- `POST /api/admin/programs/:id/enrollments/:enrollmentId/withdraw`
- `POST /api/admin/programs/:id/invitations`
- `GET /api/admin/programs/:id/assignments`
- `GET /api/admin/programs/:id/enrollments`
- `GET /api/admin/programs/:id/teachers`
- `GET /api/admin/programs/:id/students`
- `GET /api/admin/students`
- `GET /api/business-plans` (admin proposals view)

**Teacher:**
- `GET /api/cohorts`
- `GET /api/teacher/businesses/pending`
- `GET /api/cohorts/:id/teams`

**Student:**
- `GET /api/students/me/team`
- `GET /api/businesses`
- `GET /api/businesses/:id/summary`

**Shared (consent, plans, cohorts):**
- `GET /api/consent`
- `POST /api/consent`
- `POST /api/consent/:id/verify`
- `POST /api/consent/:id/withdraw`
- `GET /api/businesses/:id/summary`

---

## 9. Financial System

### Currency Handling

All monetary values are stored as integers in **paise** (1/100 of a rupee) and formatted for display using `Intl.NumberFormat("en-IN", { currency: "INR" })`.

**File:** `apps/web/src/lib/format.ts`

| Function | Purpose |
|----------|---------|
| `formatPaise(paise)` | INR currency, 0 fraction digits |
| `formatPaisePrecise(paise)` | INR currency, 2 fraction digits |
| `rupeesToPaise(rupees)` | Parse rupee string to integer paise |

### Financial Models

| Model | Fields (inferred) |
|-------|-------------------|
| Sale | businessId, productId, quantity, total (paise), status (COMPLETED/REFUNDED/REVERSED) |
| Expense | businessId, category, amount (paise), status |
| Business summary | revenue, cogs, grossProfit, operatingExpenses, netProfit, inventoryQuantity, inventoryValue |

### Reversal Requests

- Students can request reversal of sales
- Teachers/admins can approve or reject reversal requests
- Statuses tracked via `ReversalRequestStatus` enum
- Audit trail preserved

---

## 10. Business Lifecycle

### Business Registration

1. Student must be enrolled in a program and assigned to a team/cohort
2. Student submits business registration via `/student/register-business`
3. Business created with status `PENDING`
4. Teacher reviews and approves/rejects
5. Approved businesses can record sales, expenses, manage products

### Business Status Flow

```
PENDING → APPROVED (teacher approval)
PENDING → REJECTED (teacher rejection)
APPROVED → SUSPENDED (admin/teacher action)
```

When suspended: sales, expenses, and stock-ins are blocked; history remains available; reversal requests still possible.

---

## 11. Business Plan & Guardian Consent Workflow

### Business Plan Flow

```
DRAFT → SUBMITTED (student submits for review)
SUBMITTED → APPROVED (teacher approves)
SUBMITTED → CHANGES_REQUESTED (teacher requests changes)
SUBMITTED → REJECTED (teacher rejects)
CHANGES_REQUESTED → SUBMITTED (student resubmits)
APPROVED → (business can be registered)
```

Fields: programId, studentId, status, feedback, estimatedInvestmentPaise, expectedRevenuePaise, submittedAt, reviewedAt, reviewedBy.

### Guardian Consent Flow

```
RECORDED → VERIFIED (admin verifies with method + evidence)
RECORDED → WITHDRAWN (with reason)
```

Verification methods: GUARDIAN_CALL, IN_PERSON, ELECTRONIC_DECLARATION, DOCUMENT_REVIEW, OTHER.

Full withdrawal history preserved. Consent is school-scoped.

---

## 12. Academic Year & Program Management

### Academic Year Lifecycle

```
UPCOMING → ACTIVATE → ACTIVE → COMPLETED
```

Only one academic year can be active at a time. Admin creates years with name, startDate, endDate.

### Program Lifecycle

```
DRAFT → ACTIVATE → ACTIVE → COMPLETE → COMPLETED → ARCHIVE → ARCHIVED
ACTIVE → ARCHIVE → ARCHIVED
COMPLETED → ARCHIVE → ARCHIVED
```

Program fields: name, description, startDate, endDate, participationRules, schoolPolicy, requireGuardianConsent, academicYearId.

Counts tracked: teacherAssignments, enrollments, businessPlans.

---

## 13. Tenant Isolation & Multi-tenancy

### Implementation

- Every `User` belongs to a `School` via `schoolId`
- `requireAuth` looks up user by compound key `{ id, schoolId }` from JWT payload
- All data access is scoped to the user's school (inferred from service layer patterns)

### Test Evidence

**File:** `apps/api/src/__tests__/tenant-isolation.test.ts` — verifies cross-tenant access is blocked.

---

## 14. Concurrency & Idempotency

### Concurrency Controls

| File | Purpose |
|------|---------|
| `apps/api/src/services/business-lock.ts` | Optimistic/pessimistic locking for business operations |
| `apps/api/src/__tests__/sale-concurrency.test.ts` | Concurrent sale handling |
| `apps/api/src/__tests__/stockin-concurrency.test.ts` | Concurrent stock-in handling |
| `apps/api/src/__tests__/expense-concurrency.test.ts` | Concurrent expense handling |
| `apps/api/src/__tests__/concurrency-harness.test.ts` | General concurrency test harness |

### Idempotency

| File | Purpose |
|------|---------|
| `apps/api/src/services/idempotency.ts` | Idempotency key storage and replay prevention |
| `apps/api/src/__tests__/idempotency.test.ts` | Idempotency behavior tests |
| `apps/api/src/__tests__/idempotency-cleanup.test.ts` | Idempotency key cleanup |
| `apps/api/src/__tests__/route-idempotency.test.ts` | Route-level idempotency |
| `apps/web/src/lib/idempotency.ts` | `generateIdempotencyKey()` for client-side key generation |

Frontend supports optional `Idempotency-Key` header on write operations (`apps/web/src/lib/api.ts:36-38`).

---

## 15. Audit Trail

| Aspect | Implementation |
|--------|---------------|
| Audit logging service | `apps/api/src/services/audit.ts` |
| Audit actions | `AuditAction` enum in Prisma schema |
| Guardian consent events | `ConsentEvent[]` array on Consent model (recorded, verified, withdrawn with timestamps) |
| Reversal request audit | `requestedBy`, `approvedBy`, status transitions |
| 401 unauthorized events | Frontend dispatches `youthbiz:unauthorized` window event |

---

## 16. Testing

### Test Results (all passing)

| Suite | Files | Tests | Status |
|-------|-------|-------|--------|
| API (`apps/api`) | 18 | 167 | All passed |
| Web (`apps/web`) | 6 | 12 | All passed |

### API Test Files (18)

`workflow.test.ts`, `tenant-isolation.test.ts`, `stockin-concurrency.test.ts`, `sale-concurrency.test.ts`, `route-idempotency.test.ts`, `product-reliability.test.ts`, `institutional-remediation.test.ts`, `institutional-readiness.test.ts`, `idempotency.test.ts`, `idempotency-cleanup.test.ts`, `financial.test.ts`, `financial-integrity.test.ts`, `financial-governance.test.ts`, `expense-concurrency.test.ts`, `concurrency-harness.test.ts`, `business-suspension.test.ts`, `business-review-idempotency.test.ts`, `auth.test.ts`

### Web Test Files (6)

`teacher/Approvals.test.tsx`, `student/suspended-pages.test.tsx`, `student/BusinessPlan.test.tsx`, `admin/Dashboard.test.tsx` (plus 2 others not individually read)

### Test Runner

- Vitest 5.1.0 for both API and web
- `apps/api/vitest.config.ts` and `apps/web/vitest.config.ts` present

---

## 17. DevOps & Deployment

### Build & Run Scripts (inferred from package.json)

| Script | Purpose |
|--------|---------|
| `dev` | Start development server |
| `build` | Production build |
| `test` | Run test suite |
| `lint` | Run linter |
| `db:seed` | Seed database |

### Environment

- **Port:** 5000 (default, configurable via `PORT` env)
- **Node env:** `development` (in `.env`)
- **Database:** PostgreSQL on `localhost:5432`, database `youthbiz`, schema `public`
- **Dev database URL:** `postgresql://postgres:1234@localhost:5432/youthbiz?schema=public`

### Production Readiness Concerns

- `.env` contains hardcoded dev credentials (committed to repo)
- JWT_SECRET is only 32 chars minimum (meets requirement but not strong)
- No HTTPS/TLS configuration observed
- No reverse proxy (nginx, etc.) configuration observed
- No CI/CD pipeline configuration observed in root
- No Dockerfile or docker-compose observed

---

## 18. Code Quality Observations

### Strengths

- Consistent error handling via `HttpError` + `success`/`failure` response helpers
- Centralized env validation with fail-fast on missing `JWT_SECRET`
- Singleton `PrismaClient` instance
- Role-based middleware (`requireAuth`, `requireRole`)
- Idempotency support on write operations
- Optimistic/pessimistic locking for concurrent operations
- Comprehensive test coverage (179 total tests, all passing)
- Paise-based integer arithmetic for financial values (avoids floating-point errors)
- INR currency formatting with `Intl.NumberFormat`

### Weaknesses / Risks

- Token stored in `localStorage` (XSS vulnerability)
- No refresh token mechanism
- Dev credentials committed in `.env`
- Demo credentials hardcoded in `Login.tsx`
- No rate limiting observed on auth endpoints
- No CSRF protection
- Multiple files were truncated during inspection (schema.prisma remainder, some route/service files), so full coverage could not be verified
- Frontend error boundaries not clearly observed
- No OpenAPI/Swagger documentation observed

---

## 19. File-Level Evidence Index

### Backend Core

| File | Lines | Key Content |
|------|-------|-------------|
| `apps/api/src/middleware/auth.ts` | 65 | `requireAuth`, `requireRole`, Express.Request augmentation |
| `apps/api/src/lib/env.ts` | 33 | Env loading, JWT_SECRET min 32 enforcement |
| `apps/api/src/lib/jwt.ts` | 19 | `signToken`, `verifyToken` |
| `apps/api/src/lib/password.ts` | 11 | bcrypt salt 10, hash/verify |
| `apps/api/src/lib/errors.ts` | 29 | `HttpError`, `notFound`, `forbidden`, `badRequest`, `conflict` |
| `apps/api/src/lib/api-response.ts` | 23 | `success`, `failure`, `paramId` |
| `apps/api/src/lib/prisma.ts` | 14 | PrismaClient singleton, dev query logging |
| `apps/api/prisma/schema.prisma` | (truncated) | All enums and models |
| `apps/api/prisma/seed.ts` | (truncated) | Demo seed |

### Frontend Core

| File | Lines | Key Content |
|------|-------|-------------|
| `apps/web/src/lib/api.ts` | 87 | Fetch wrapper, Bearer auth, retry, idempotency, 401 handling |
| `apps/web/src/lib/auth.tsx` | 63 | `AuthProvider`, token refresh, unauthorized event |
| `apps/web/src/lib/auth-context.ts` | 21 | `AuthUser` interface (id, username, name, role, schoolId, status, school) |
| `apps/web/src/lib/business-provider.tsx` | 79 | `BusinessProvider`, localStorage persistence |
| `apps/web/src/lib/business-context.ts` | 20 | `BusinessState`, `StudentBusiness` interfaces |
| `apps/web/src/lib/useAuth.ts` | 8 | `useAuth` hook |
| `apps/web/src/lib/useBusiness.ts` | 10 | `useBusiness` hook |
| `apps/web/src/lib/idempotency.ts` | 6 | `generateIdempotencyKey` |
| `apps/web/src/lib/format.ts` | 47 | Paise/INR formatting, date formatting |
| `apps/web/src/pages/Login.tsx` | 90 | Login form, demo credentials |
| `apps/web/src/pages/admin/Dashboard.tsx` | 324 | Institution overview dashboard |
| `apps/web/src/pages/admin/AcademicYears.tsx` | 134 | Academic year CRUD + activate |
| `apps/web/src/pages/admin/Programs.tsx` | 193 | Program CRUD + status transitions |
| `apps/web/src/pages/admin/ProgramDetail.tsx` | 256 | Teacher assignment, enrollment, invitations |
| `apps/web/src/pages/admin/Proposals.tsx` | 136 | Business plan review queue |
| `apps/web/src/pages/admin/Consent.tsx` | 237 | Guardian consent record/verify/withdraw |
| `apps/web/src/pages/student/Dashboard.tsx` | 228 | My Business dashboard |
| `apps/web/src/pages/teacher/Dashboard.tsx` | 264 | Teaching overview dashboard |

---

## 20. Data Flow Summary

```
Client (React)                          Server (Express + Prisma)
--------                                -----------------------
1. Login: POST /api/auth/login          → verify password (bcrypt)
                                          → sign JWT (24h)
                                          → return { token, user }
2. Store token in localStorage
3. API requests: Authorization: Bearer  → requireAuth: verify JWT,
      <token>                             look up user (id, schoolId),
                                          check status === ACTIVE
                                          → requireRole: check role
                                          → service layer business logic
                                          → Prisma → PostgreSQL
4. Response: { success: true, data }    → JSON response
   or { success: false, error: {...} }
```

---

## 21. Recommendations

### High Priority

1. **Remove committed credentials** — `apps/api/.env` contains `DATABASE_URL` with password `1234` and a dev `JWT_SECRET`. Move to environment variables only, add `.env` to `.gitignore`.
2. **Switch token storage** — Move from `localStorage` to HttpOnly, Secure, SameSite cookies to mitigate XSS token theft.
3. **Add refresh token rotation** — Implement short-lived access tokens with refresh tokens to reduce exposure window.
4. **Add rate limiting** — Protect `/api/auth/login` against brute force.
5. **Remove hardcoded demo credentials** from `Login.tsx`.

### Medium Priority

6. **Add CSRF protection** — Especially if moving to cookie-based auth.
7. **Add OpenAPI/Swagger docs** — For API discoverability.
8. **Add frontend error boundaries** — For graceful error handling.
9. **Add CI/CD pipeline** — GitHub Actions or similar for automated testing.
10. **Add Docker support** — For containerized deployment.

### Low Priority

11. **Complete schema inspection** — Some files were truncated during this audit; full `schema.prisma` review recommended.
12. **Add API versioning** — e.g., `/api/v1/`.
13. **Add request logging** — Structured logs for production debugging.

---

## 22. Conclusion

YouthBiz is a well-structured school entrepreneurship platform with a clean separation of concerns, comprehensive role-based access control, financial integrity (paise-based arithmetic), concurrency controls, idempotency, and audit trails. The codebase has strong test coverage (179 tests, all passing) and follows consistent patterns for error handling, authentication, and service-layer business logic.

Primary concerns are security-related: committed dev credentials, `localStorage` token storage, no refresh tokens, no rate limiting, and no CSRF protection. These should be addressed before production deployment.

**Inspection-only:** No source code, database, configuration, or dependencies were modified during this audit.

---

*End of audit report.*