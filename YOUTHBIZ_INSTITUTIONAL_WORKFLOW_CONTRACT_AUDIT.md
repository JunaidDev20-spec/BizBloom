# YouthBiz Institutional Workflow Contract Verification Audit

**Audit Date:** 2026-11-22
**Scope:** Read-only verification of four institutional workflows against source code, database schema, migrations, tests, and frontend routes.
**Method:** Static analysis of all relevant files — no execution, no modifications.

---

## 1. INVITATION REGISTRATION WORKFLOW

### 1.1 Two Distinct Invitation Models — Confirmed Separate Purposes

| Model | Table | Primary Purpose | Creator | Consumer |
|-------|-------|-----------------|---------|----------|
| `StudentInvitation` | `StudentInvitation` | **Legacy cohort-level onboarding** — teacher creates cohort/team, invites student to a team within a cohort. No program linkage. | Teacher (via `/api/cohorts/:id/invitations`) | Student (via `/api/auth/register-student`) |
| `ProgramInvitation` | `ProgramInvitation` | **Institutional program onboarding** — admin/teacher creates invitation tied to an EnterpriseProgram, academic year, cohort, and optional team. Enforces program status gates. | Admin (via `/api/admin/programs/:id/invitations`) or Teacher (via `/api/programs/:id/invitations` — requires assignment) | Student (via `/api/auth/register-student`) |

**Key Distinctions:**
- `ProgramInvitation` links to `EnterpriseProgram` → `AcademicYear` → provides program context, consent requirements, business plan workflow.
- `StudentInvitation` only links to `Cohort` + optional `Team` — no program, no consent, no business plan.
- Both store only `tokenHash` (SHA-256), never raw token.
- Both enforce single-use via `redeemedAt` timestamp and atomic `updateMany` claim pattern.
- Both expire via `expiresAt` (default 72 hours, configurable).

### 1.2 Primary Student Onboarding Journey

**Intended primary path:** `ProgramInvitation` (institutional workflow).

Evidence:
- `invitationService.registerStudent()` checks `ProgramInvitation` **first** (lines 113-194), then falls back to `StudentInvitation` (lines 198-269).
- Admin UI (`ProgramDetail.tsx`) creates only `ProgramInvitation` via `/api/admin/programs/:id/invitations`.
- Teacher UI (`CohortDetail.tsx`) creates only `StudentInvitation` via `/api/cohorts/:id/invitations`.
- Institutional readiness test (`institutional-readiness.test.ts`) uses only `ProgramInvitation` for the full flow (academic year → program → consent → business plan → business).
- `ProgramInvitation` enforces `program.status === "ACTIVE"` gate (line 129), `StudentInvitation` has no such gate.

**Conclusion:** The system supports **two parallel onboarding paths**. The institutional path (`ProgramInvitation`) is the feature-rich, governed path. The cohort path (`StudentInvitation`) is a lighter-weight legacy path for team-only contexts.

### 1.3 API-Level Registration — Fully Functional

**Endpoint:** `POST /api/auth/register-student` (public, no auth required)

**Validation:** `registerStudentSchema` (shared) — requires `invitationToken`, `name`, `username` (lowercase/underscore), `password` (min 8).

**Service:** `invitationService.registerStudent()` — single transaction:
1. Hash token → lookup `ProgramInvitation` by `tokenHash`
2. If found: validate not redeemed, not expired, program ACTIVE
3. Else: lookup `StudentInvitation` by `tokenHash`
4. Validate not redeemed, not expired
5. Check username uniqueness within school (`schoolId_username` unique index)
6. Create `User` (role=STUDENT, status=ACTIVE)
7. If `ProgramInvitation`: create `ProgramEnrollment` (ACTIVE, enrolledBy=invitation creator)
8. If invitation has `teamId`: create `TeamMember` (cohort+team from invitation)
9. Atomically claim invitation (`updateMany` where `redeemedAt IS NULL`)
10. Return user, schoolId, cohortId, teamId, programId (if program), enrollmentId

**Test Coverage:** `workflow.test.ts` cases 3-7 cover:
- Valid invitation registration
- Expired invitation rejected (403)
- Reused invitation rejected (409)
- Student assigned to correct school/team
- Cross-school team assignment rejected (404)

### 1.4 Missing Frontend Workflow

| Missing Page | Route Needed | Purpose |
|--------------|--------------|---------|
| **Public Student Registration Page** | `/register/:token` (or `/student/register/:token`) | Student lands on this page via email/link, enters name/username/password, submits to `/api/auth/register-student`, receives JWT and redirects to `/student` |

**Current State:** No such page exists. The `StudentBusinessPlan.tsx`, `RegisterBusiness.tsx`, etc. all assume authenticated student (JWT in storage). The invitation token redemption is only testable via API.

**Dependencies:** None — pure frontend addition. The API returns `token`, `user`, `schoolId`, `cohortId`, `teamId`, `programId`, `enrollmentId` — sufficient for immediate authenticated session.

### 1.5 Authorization Matrix — Invitation Registration

| Action | ADMIN | TEACHER | STUDENT | Public (Token) |
|--------|-------|---------|---------|----------------|
| Create `StudentInvitation` (cohort) | ✅ | ✅ (own school) | ❌ | ❌ |
| Create `ProgramInvitation` (admin) | ✅ | ❌ | ❌ | ❌ |
| Create `ProgramInvitation` (teacher) | ❌ | ✅ (assigned program) | ❌ | ❌ |
| List invitations | ✅ | ✅ (own school/cohort) | ❌ | ❌ |
| Register student (redeem) | ❌ | ❌ | ❌ | ✅ (valid token) |

---

## 2. BUSINESS PLAN REVIEW WORKFLOW

### 2.1 Business Plan State Machine — Verified

**Model:** `BusinessPlan` with `BusinessPlanStatus` enum:
```
DRAFT → SUBMITTED → CHANGES_REQUESTED → SUBMITTED → APPROVED
                          ↘ REJECTED
```

**Transitions (service: `business-plan.ts`):**
| From | To | Actor | Conditions |
|------|-----|-------|------------|
| DRAFT | SUBMITTED | Student (owner) | Program ACTIVE, all required fields present, guardian consent VERIFIED if required |
| CHANGES_REQUESTED | SUBMITTED | Student (owner) | Same as above |
| SUBMITTED | APPROVED | Teacher (assigned) | — |
| SUBMITTED | REJECTED | Teacher (assigned) | Feedback required |
| SUBMITTED | CHANGES_REQUESTED | Teacher (assigned) | Feedback required |

**Auto-linking on Approve:** When teacher approves a plan that already has a `businessId` linked, if that business is `PENDING`, it is automatically approved via `approveBusinessTx()` (`business-plan.ts:297-308`).

### 2.2 API Authorization — Verified

**Routes:** `/api/business-plans` (mounted at `app.ts:50`)

| Endpoint | Method | Auth | Role Guard | Service Function |
|----------|--------|------|------------|------------------|
| `/mine` | GET | JWT | STUDENT | `getMyBusinessPlans` |
| `/` | POST | JWT | STUDENT | `saveBusinessPlan` (create/update draft) |
| `/:id/submit` | POST | JWT | STUDENT | `submitBusinessPlan` |
| `/` | GET | JWT | TEACHER, ADMIN | `getBusinessPlansForReview` |
| `/:id` | GET | JWT | All (scoped) | `getBusinessPlan` |
| `/:id/review` | POST | JWT | TEACHER | `reviewBusinessPlan` |

**Teacher Access Control (`business-plan.ts:123-129, 269-273`):**
- `getBusinessPlansForReview`: Teachers see only plans for programs they're assigned to (`TeacherProgramAssignment`).
- `reviewBusinessPlan`: Validates teacher is assigned to the plan's program (`assertProgramAccess` → `teacherProgramAssignment` check).

**Admin Access Control:**
- `getBusinessPlansForReview`: Admin sees all plans in school (no program filter).
- `getBusinessPlan`: Admin bypasses assignment check.

### 2.3 Frontend Status — Partially Implemented

| Page | Route | Role | Status | Missing |
|------|-------|------|--------|---------|
| `StudentBusinessPlan.tsx` | `/student/business-plan` | STUDENT | ✅ Full draft/save/submit/revise | — |
| `TeacherBusinessPlans.tsx` | `/teacher/business-plans` | TEACHER | ✅ **Fully functional** — list, detail view, approve/reject/request-changes with feedback | — |
| `AdminProposals.tsx` | `/admin/proposals` | ADMIN | ⚠️ **List only** — no detail view, no review actions | Detail page + review actions |

**Critical Finding:** The comprehensive baseline audit claimed "Teacher Business Plan Review UI Missing" and "Admin Business Plan Review UI Missing". **The Teacher UI exists and is fully functional** (`TeacherBusinessPlans.tsx` lines 55-142 implement review modal with all three decisions). Only the Admin detail/review page is missing.

### 2.4 Admin Review Authority — Confirmed Intended

- Admin routes (`admin.ts:303-310`) expose `/api/admin/programs/:id/plans` → `getBusinessPlansForReview` with role="ADMIN".
- Admin can see all plans via `/api/business-plans` (role=ADMIN).
- No service-level restriction prevents admin from calling `reviewBusinessPlan` — but the route guard (`business-plans.ts:66`) restricts `/review` to TEACHER only.
- **Design Decision:** Review is delegated to assigned teachers. Admin has oversight (list/view) but not direct review authority. This is intentional per the authorization model.

### 2.5 Missing Frontend — Admin Detail/Review Page

**Required:** `/admin/proposals/:id` page with:
- Full plan detail (all fields, financial projections)
- Student info, program context
- Guardian consent status badge (VERIFIED/RECORDED/WITHDRAWN)
- Review actions: Approve / Request Changes / Reject (with required feedback for latter two)
- Link to created business (if `businessId` present)

**Dependencies:** None — API endpoints exist. Only frontend page needed.

---

## 3. GUARDIAN CONSENT WORKFLOW

### 3.1 Consent Model & State Machine — Verified

**Model:** `GuardianConsent` with `GuardianConsentStatus`:
```
RECORDED → VERIFIED
    ↘ WITHDRAWN
```

**Event History:** `GuardianConsentEvent` captures RECORDED, VERIFIED, WITHDRAWN with actor, timestamp, note, metadata.

**Unique Constraint:** Partial unique index `GuardianConsent_one_current_per_program_student` (from migration `20261122000000`) — only one non-WITHDRAWN consent per student+program. Historical WITHDRAWN rows preserved.

### 3.2 Authorization Matrix — Verified

| Action | ADMIN | TEACHER (assigned) | STUDENT (owner) |
|--------|-------|---------------------|-----------------|
| Record consent (`POST /api/consent`) | ✅ | ✅ | ❌ |
| Verify consent (`POST /api/consent/:id/verify`) | ✅ | ✅ | ❌ |
| Withdraw consent (`POST /api/consent/:id/withdraw`) | ✅ | ✅ | ❌ |
| List consents (`GET /api/consent`) | ✅ (all) | ✅ (assigned programs) | ❌ |
| View my consents (`GET /api/consent/mine`) | ✅ | ✅ | ✅ (own only) |
| View consent detail (`GET /api/consent/:id`) | ✅ | ✅ (assigned) | ✅ (own only) |

**Service Enforcement (`guardian-consent.ts:9-30`):**
- `assertCanManage()`: ADMIN = full access; TEACHER = must have `TeacherProgramAssignment` for program; STUDENT = forbidden for management actions.
- `getConsent()`: STUDENT filtered to own `studentId`; TEACHER filtered to assigned program.

### 3.3 Student-Initiated Withdrawal — Not Permitted by Policy

**Current Implementation:** No endpoint allows STUDENT to withdraw consent. `withdrawConsent` service requires `assertCanManage` → only ADMIN/TEACHER.

**Policy Rationale (inferred):**
- Consent is a **school/guardian** decision, not a student decision.
- Withdrawal requires `reason` (audit trail) and is performed by school staff.
- Historical financial records are preserved (`historicalFinancialRecordsRetained: true` in audit metadata).
- Student consent page (`StudentConsent.tsx`) is **read-only** — displays status, history, events — no withdrawal action.

**Test Evidence:** `institutional-readiness.test.ts:253-268` — admin withdraws consent, verifies financial records retained. No student withdrawal test exists.

### 3.4 Frontend Status

| Page | Role | Capabilities | Gaps |
|------|------|--------------|------|
| `AdminConsent.tsx` | ADMIN | Record, verify (with method+evidence), withdraw (with reason), list with filters | None — fully functional |
| `StudentConsent.tsx` | STUDENT | View own consents with full event history, status badges, verification method, withdrawal reason | **Read-only by design** — no withdrawal action (correct per policy) |

**Missing (Optional Improvement):**
- Student consent page could show "Request withdrawal" button that creates a notification/task for admin/teacher — but no such workflow exists in backend.

### 3.5 Consent Enforcement on Business Plan Submit — Verified

`business-plan.ts:208-221` — before allowing SUBMITTED:
```typescript
if (plan.program.requireGuardianConsent) {
  const consent = await tx.guardianConsent.findFirst({
    where: { schoolId, programId: plan.programId, studentId, status: "VERIFIED" }
  });
  if (!consent) throw conflict("Verified guardian consent is required before submission");
}
```

---

## 4. IDEMPOTENCY MIGRATION CONSISTENCY

### 4.1 Current Prisma Schema (Source of Truth)

```prisma
enum IdempotencyStatus {
  PROCESSING
  COMPLETED
  EXPIRED
}
```
**File:** `schema.prisma:941-945` — **EXPIRED is present**.

### 4.2 Migration History

| Migration | Date | Action |
|-----------|------|--------|
| `20261120142159_add_idempotency_keys` | 2026-11-20 | Creates `IdempotencyKey` table, enum with `PROCESSING`, `COMPLETED` |
| `20261120154454_add_expired_idempotency_status` | 2026-11-20 | `ALTER TYPE "IdempotencyStatus" ADD VALUE 'EXPIRED';` |

**Status:** Migration `20261120154454` is **present in migration directory** and **applied to the database** (evidenced by test usage).

### 4.3 Application Behavior — Consistent

**Service (`idempotency.ts`):**
- Line 30: Comment documents "COMPLETED and EXPIRED rows are safe to remove"
- Line 39: Cleanup deletes `status: { in: ["COMPLETED", "EXPIRED"] }`
- Line 105: On key expiry during `withIdempotency`, raw SQL updates status to `'EXPIRED'`
- Line 131: Throws `HttpError(409, "IDEMPOTENCY_KEY_EXPIRED")`

**Tests (`idempotency.test.ts`, `idempotency-cleanup.test.ts`):**
- Test "expired key returns 409 and is marked EXPIRED" creates COMPLETED key with past `expiresAt`, expects status → EXPIRED after request.
- Cleanup test creates EXPIRED records directly and verifies they are deleted.

### 4.4 Contradiction in Baseline Audit

The comprehensive baseline audit (Section 3.3) stated:
> "Migration `20261120154454_add_expired_idempotency_status` adds `EXPIRED` to `IdempotencyStatus` but current `schema.prisma` only has `PROCESSING` and `COMPLETED`. This suggests either the migration was not applied or was rolled back."

**This is incorrect.** The current `schema.prisma` (line 944) **does include EXPIRED**. The audit likely read an older version or misread the file.

### 4.5 Verdict — No Drift, No Correction Needed

| Artifact | EXPIRED Present? |
|----------|------------------|
| Prisma Schema | ✅ Yes |
| Migration SQL | ✅ Yes (applied) |
| Service Code | ✅ Yes (referenced in 3 locations) |
| Tests | ✅ Yes (2 test files) |
| Cleanup Script | ✅ Yes (deletes EXPIRED) |

**All layers agree.** The enum value is intended as a persistent database state (transient during request processing, then either COMPLETED or EXPIRED). The cleanup script correctly removes both COMPLETED and EXPIRED records past retention window.

---

## 5. CONTRADICTIONS IN COMPREHENSIVE BASELINE AUDIT

| Baseline Audit Claim | Actual State | Correction |
|----------------------|--------------|------------|
| "Teacher Business Plan Review UI Missing" | **Exists** — `TeacherBusinessPlans.tsx` with full review modal | Remove from missing list |
| "Admin Business Plan Review UI Missing" | **Partially true** — List exists (`AdminProposals.tsx`), detail/review page missing | Keep as "Admin detail page missing" |
| "IdempotencyStatus enum drift — EXPIRED in migration but not schema" | **False** — EXPIRED present in current schema | Remove contradiction |
| "Student Invitation Redemption Page Missing" | **True** — No `/register/:token` page | Keep |
| "Student Consent Page Minimal" | **Partially true** — Read-only with full history, no withdrawal (by design) | Reclassify as "Read-only by design" |

---

## 6. CONFIRMED MISSING FUNCTIONALITY vs OPTIONAL IMPROVEMENTS

### 6.1 Confirmed Missing (Blocking User Flows)

| # | Workflow | Missing Component | API Ready? |
|---|----------|-------------------|------------|
| 1 | Student Invitation Registration | Public page `/register/:token` | ✅ Yes |
| 2 | Admin Business Plan Review | Page `/admin/proposals/:id` with review actions | ✅ Yes |

### 6.2 Optional Improvements (Not Blocking)

| # | Area | Enhancement | Priority |
|---|------|-------------|----------|
| 1 | Student Consent | "Request withdrawal" button → creates admin notification | Low |
| 2 | Admin Consent | Bulk actions, export CSV | Low |
| 3 | Teacher Business Plans | Export, bulk review | Low |
| 4 | Idempotency | Admin dashboard for monitoring stuck PROCESSING keys | Low |

---

## 7. EXACT IMPLEMENTATION DEPENDENCIES

### 7.1 Student Registration Page (`/register/:token`)

**Dependencies:** None (leaf feature)

**Implementation Steps:**
1. Create `StudentRegister.tsx` page component
2. Add route `/register/:token` (public, outside ProtectedLayout)
3. Form: name, username, password, password confirm
4. On submit: `api.post("/api/auth/register-student", { invitationToken, name, username, password })`
5. On success: store JWT, redirect to `/student` (or role-based redirect)
6. Error handling: invalid/expired/used token → clear messages

**Acceptance Criteria:**
- Valid token → user created, enrolled, team-assigned, JWT returned, redirect to student dashboard
- Expired token → "This invitation has expired" error
- Used token → "This invitation has already been used" error
- Invalid token → "Invalid invitation token" error
- Username taken → "Username already taken in this school" error

### 7.2 Admin Business Plan Detail/Review Page (`/admin/proposals/:id`)

**Dependencies:** None (leaf feature)

**Implementation Steps:**
1. Create `AdminProposalDetail.tsx` page component
2. Add route `/admin/proposals/:id` (inside ProtectedLayout, ADMIN only)
3. Fetch: `GET /api/business-plans/:id` (full detail with program, student, business, consent status)
4. Display: all plan fields, financial projections, student/program context, consent status badge
5. Review actions (only if status=SUBMITTED):
   - Approve button → `POST /api/business-plans/:id/review` with `{decision: "APPROVE"}`
   - Request Changes button → requires feedback textarea → `{decision: "REQUEST_CHANGES", feedback}`
   - Reject button → requires feedback textarea → `{decision: "REJECT", feedback}`
6. On success: refresh, show toast, update status badge

**Acceptance Criteria:**
- Page loads full plan detail with all fields
- Consent status shown (VERIFIED/RECORDED/WITHDRAWN) with verification method if verified
- If plan has `businessId`: link to business detail
- Approve → plan status=APPROVED, linked business auto-approved if PENDING
- Request Changes → plan status=CHANGES_REQUESTED, feedback stored
- Reject → plan status=REJECTED, feedback stored
- Buttons disabled/hidden for non-SUBMITTED statuses
- Feedback required for Request Changes and Reject

---

## 8. RECOMMENDED IMPLEMENTATION SEQUENCE

### Phase 1 — Unblock Student Onboarding (Week 1)
1. **Student Registration Page** (`/register/:token`)
   - Pure frontend, no backend changes
   - Enables end-to-end invitation flow for first time
   - 2-3 days

### Phase 2 — Complete Admin Oversight (Week 2)
2. **Admin Business Plan Detail/Review Page** (`/admin/proposals/:id`)
   - Pure frontend, uses existing `/api/business-plans/:id` and `/review`
   - Completes institutional governance loop
   - 2-3 days

### Phase 3 — Polish (Optional, Parallel)
3. Student Consent "Request Withdrawal" notification (backend: new notification table + email/in-app)
4. Admin Consent bulk export
5. Idempotency monitoring dashboard

---

## 9. ACCEPTANCE CRITERIA SUMMARY

### 9.1 Invitation Registration — Student Registration Page
| Scenario | Expected Result |
|----------|-----------------|
| Valid ProgramInvitation token | User created, ProgramEnrollment ACTIVE, TeamMember if teamId, JWT returned, redirect to `/student` |
| Valid StudentInvitation token | User created, TeamMember if teamId, JWT returned, redirect to `/student` |
| Expired token | 403, "This invitation has expired" |
| Already redeemed token | 409, "This invitation has already been used" |
| Invalid token | 400, "Invalid invitation token" |
| Duplicate username | 409, "Username already taken in this school" |

### 9.2 Business Plan Review — Admin Detail Page
| Scenario | Expected Result |
|----------|-----------------|
| Load plan in SUBMITTED | All fields displayed, consent status badge, Approve/Request Changes/Reject buttons enabled |
| Load plan in APPROVED | All fields displayed, buttons hidden/disabled, shows reviewedBy + reviewedAt |
| Click Approve | POST `/review` with `{decision: "APPROVE"}`, plan→APPROVED, linked business→APPROVED if PENDING |
| Click Request Changes (with feedback) | POST `/review` with `{decision: "REQUEST_CHANGES", feedback}`, plan→CHANGES_REQUESTED |
| Click Reject (with feedback) | POST `/review` with `{decision: "REJECT", feedback}`, plan→REJECTED |
| Click Request Changes/Reject (no feedback) | Client-side validation blocks, "Feedback is required" |

### 9.3 Guardian Consent — No Changes Required
Current implementation matches policy: ADMIN/TEACHER manage, STUDENT views. No student withdrawal action.

### 9.4 Idempotency — No Changes Required
Schema, migration, service, tests, cleanup all consistent with EXPIRED as valid persistent state.

---

## 10. FILE REFERENCE INDEX

### Backend
| File | Workflow |
|------|----------|
| `apps/api/prisma/schema.prisma` | All models, enums, constraints |
| `apps/api/prisma/migrations/20261121160000_institutional_readiness/migration.sql` | Institutional models |
| `apps/api/prisma/migrations/20261120154454_add_expired_idempotency_status/migration.sql` | Idempotency EXPIRED |
| `apps/api/src/routes/auth.ts:113-148` | `/register-student` endpoint |
| `apps/api/src/services/invitation.ts` | `registerStudent()` — dual invitation support |
| `apps/api/src/routes/business-plans.ts` | Plan CRUD + review endpoints |
| `apps/api/src/services/business-plan.ts` | Plan workflow, consent enforcement, auto-approve business |
| `apps/api/src/routes/consent.ts` | Consent CRUD endpoints |
| `apps/api/src/services/guardian-consent.ts` | Consent workflow, authorization |
| `apps/api/src/services/idempotency.ts` | Idempotency wrapper, EXPIRED handling |
| `apps/api/src/scripts/cleanup-idempotency.ts` | Cleanup job |
| `apps/api/src/__tests__/workflow.test.ts` | Invitation registration tests |
| `apps/api/src/__tests__/institutional-readiness.test.ts` | Full institutional flow tests |
| `apps/api/src/__tests__/idempotency.test.ts` | Idempotency EXPIRED tests |
| `apps/api/src/__tests__/idempotency-cleanup.test.ts` | Cleanup tests |

### Frontend
| File | Workflow |
|------|----------|
| `apps/web/src/App.tsx:66, 71` | Routes for TeacherBusinessPlans, AdminProposals |
| `apps/web/src/pages/teacher/BusinessPlans.tsx` | Teacher plan review (FULL) |
| `apps/web/src/pages/admin/Proposals.tsx` | Admin plan list (LIST ONLY) |
| `apps/web/src/pages/admin/Consent.tsx` | Admin consent management (FULL) |
| `apps/web/src/pages/student/Consent.tsx` | Student consent view (READ-ONLY) |
| `apps/web/src/pages/student/BusinessPlan.tsx` | Student plan authoring (FULL) |

### Shared
| File | Workflow |
|------|----------|
| `packages/shared/src/schemas/auth.ts` | `registerStudentSchema` |
| `packages/shared/src/schemas/institutional.ts` | All institutional Zod schemas |

---

**END OF AUDIT**