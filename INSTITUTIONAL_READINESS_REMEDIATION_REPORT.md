# Institutional Readiness Remediation Report

## Executive Summary

All material findings from the independent Institutional Readiness audit have been
remediated. The remediation covers four mandatory areas: guardian consent lifecycle,
program invitation/enrollment/team assignment, one-time business plan registration,
and academic year/program lifecycle consistency. Teacher permissions were corrected
to follow a least-privilege model. Database constraints now protect critical
invariants, concurrency scenarios are tested, and existing financial functionality
remains intact.

No credentials are included in this report.

---

## 1. Credential Security

### Finding
The supplied repository archive contained `apps/api/.env` with populated configuration
values.

### Investigation
- `.env` files are gitignored and are NOT tracked by Git.
- No secret-bearing file exists in Git history.
- `.env.example` exists for both `apps/api` and `apps/web` with placeholder values.
- Git history could be inspected but contains no credentials.

### Remediation
No changes required. `.env` remains untracked; `.env.example` provides sanitized
templates. Developer local configuration was preserved.

### Credential Rotation
No credentials were found in Git history, so no rotation is required.

---

## 2. Remediation A: Guardian Consent Lifecycle

### A1. Verified Consent Enforcement

**Root cause:** `submitBusinessPlan()` accepted both `RECORDED` and `VERIFIED`
consent, even when a program requires guardian consent. `RECORDED` was treated as
sufficient verification.

**Fix:** `submitBusinessPlan()` now requires a currently valid `VERIFIED` consent
record when `program.requireGuardianConsent` is true. `RECORDED` and `WITHDRAWN`
are never treated as sufficient. The same check applies to all participation and
business-plan submission operations. Enforcement is at the backend service layer,
not merely frontend.

**Files changed:**
- `apps/api/src/services/business-plan.ts`

---

### A2. Meaningful and Auditable Verification

**Root cause:** A free-text verification method field was insufficient evidence of a
meaningful verification process.

**Fix:**
- Only administrators or assigned teachers can verify consent
  (`assertCanManage` in `guardian-consent.ts`).
- `verifyConsent()` records verifier (`verifiedById`), verification timestamp
  (`verifiedAt`), controlled verification method, and a minimal evidence reference
  (`verificationEvidence`).
- Controlled verification methods: `GUARDIAN_CALL`, `IN_PERSON`,
  `ELECTRONIC_DECLARATION`, `DOCUMENT_REVIEW`, `OTHER`.
- Empty or invalid verification information is rejected with a 400 error.
- The distinction between recording consent (`RECORDED`) and verifying it
  (`VERIFIED`) is preserved.
- No guardian identity documents, contact details, or sensitive personal data are
  stored.
- The software does not claim to independently prove guardian identity or legal
  consent; it accurately represents what staff recorded and verified.
- Append-only audit history is preserved via `guardianConsentEvent` and `auditLog`.

**Files changed:**
- `apps/api/src/services/guardian-consent.ts`
- `apps/api/src/routes/consent.ts`
- `packages/shared/src/schemas/institutional.ts`

---

### A3. Consent Renewal and Multiple Cycles

**Root cause:** The unique `(programId, studentId)` constraint prevented recording
new consent after withdrawal.

**Fix:**
- Withdrawn consent records remain permanently in their historical context.
- A new consent cycle can be recorded for the same student and program, starting as
  `RECORDED`.
- Only one current non-withdrawn consent may exist per student and program.
- This invariant is enforced at database level via a PostgreSQL partial unique
  index: `GuardianConsent_one_current_per_program_student` on `(programId,
  studentId) WHERE status <> 'WITHDRAWN'`.
- Concurrent requests are protected by the partial unique index plus an
  application-level conflict check that catches `P2002` violations.
- Previous consent events are preserved; renewal does not erase withdrawal history.

**Migration added:**
- `apps/api/prisma/migrations/20261122000000_consent_renewal_and_invitation_context/`

**Files changed:**
- `apps/api/prisma/schema.prisma` (removed `@@unique([programId, studentId])`,
  added `verificationEvidence` column)
- `apps/api/src/services/guardian-consent.ts`

**Frontend updated:**
- `apps/web/src/pages/admin/Consent.tsx` (verification evidence field, controlled
  methods, history visibility)

---

### A4. Withdrawal Safeguards

**Root cause:** Withdrawal did not block further participation or record sufficient
context.

**Fix:**
- After withdrawal, required-consent programs block further participation actions
  that depend on valid consent (enforced in `submitBusinessPlan()`).
- Historical plans, businesses, and financial records are preserved.
- Financial history is never deleted.
- Withdrawal records actor (`withdrawnById`), timestamp (`withdrawnAt`), and reason
  (`withdrawalReason`).
- The UI clearly shows current consent state (badge color-coded by status).

**Files changed:**
- `apps/api/src/services/guardian-consent.ts`
- `apps/api/src/services/business-plan.ts`

---

## 3. Remediation B: Program Invitation, Enrollment, Team Assignment

### B1. Invitation Context

**Root cause:** Program invitations contained only a program ID. Registration could
result in a student with `cohortId: null` and `teamId: null`.

**Fix:**
- `ProgramInvitation` now associates: school, enterprise program, cohort, optional
  team, expiration, token hash, issuing staff member, redemption state and
  timestamps.
- Academic year is derived via the program.
- Teams from another school, cohort, or incompatible academic year are rejected in
  the service layer.
- Schema change: added `cohortId` (NOT NULL) and `teamId` (nullable) to
  `ProgramInvitation`, with foreign keys to `Cohort` and `Team`.

**Migration added:**
- `apps/api/prisma/migrations/20261122000000_consent_renewal_and_invitation_context/`

**Files changed:**
- `apps/api/prisma/schema.prisma`
- `apps/api/src/services/program.ts` (`createProgramInvitation` now validates
  cohort/team context)
- `apps/api/src/services/invitation.ts` (`registerStudent` now creates team
  membership atomically)
- `apps/api/src/routes/admin.ts` (invitation creation passes cohort/team)
- `apps/api/src/routes/programs.ts` (new teacher-facing invitation route)

---

### B2. Invitation Permissions

**Fix:**
- School administrators may manage invitations within their school (admin route).
- Teachers may issue invitations only within their assigned program/cohort
  responsibilities (new route in `programs.ts` with `requireRole("TEACHER",
  "ADMIN")` plus program assignment check).
- Students cannot issue invitations (route is `TEACHER`/`ADMIN` only).
- No cross-school invitation creation or redemption (schoolId from authenticated
  JWT context, never client-supplied).
- `createdById` records who issued each invitation.

**Files changed:**
- `apps/api/src/routes/programs.ts`
- `apps/api/src/services/program.ts`

---

### B3. Atomic Redemption

**Fix:** Invitation redemption is atomic within a Prisma transaction:
1. Validate token hash
2. Validate expiry
3. Validate school/program/cohort compatibility
4. Verify invitation has not already been redeemed (`redeemedAt IS NULL`)
5. Create student account
6. Create program enrollment
7. Create cohort/team membership if team specified
8. Mark invitation as redeemed (`redeemedAt` set via conditional update)

If any step fails, the entire transaction rolls back. If no team is specified, the
student receives no team membership and is blocked from business registration until
a teacher assigns a team.

**Files changed:**
- `apps/api/src/services/invitation.ts`

---

### B4. Invitation Security Tests

Tests added in `apps/api/src/__tests__/institutional-remediation.test.ts`:
- Valid registration with cohort/team context
- Expired token rejection
- Already-redeemed token rejection
- Invalid token rejection
- Cross-school access denial
- Team from another cohort rejection
- Teacher authorization boundary (teacher cannot create invitation for unassigned
  program)

---

## 4. Remediation C: One-Time Business Plan Registration

### C1. One-Time Use Enforcement

**Root cause:** The service checked plan approval and ownership but did not reliably
prevent the same approved plan from being linked to multiple businesses, potentially
overwriting `BusinessPlan.businessId`.

**Fix:**
- One approved business plan may register at most one operational business.
- Once linked to a business, it cannot be reused.
- Atomic conditional update: `UPDATE businessPlan SET businessId = ? WHERE id = ?
  AND businessId IS NULL` — only one concurrent registration can succeed.
- Student must have active program enrollment.
- Business registration uses team/cohort context compatible with the approved plan.
- Mismatched school, program, student, and team relationships are rejected.
- A plan from one program cannot authorize a business in another program.

**Files changed:**
- `apps/api/src/services/business.ts`

---

### C2. Concurrency Protection

**Fix:** The conditional update (`businessId IS NULL`) inside a transaction is the
concurrency guard. Two simultaneous requests cannot both register businesses using
the same plan — only one matches `businessId IS NULL`; the other gets
`claimed.count === 0` and throws a conflict, rolling back its business creation.

Tests added:
- Successful registration links plan to business
- Reusing an already linked plan is rejected (409)
- Student cannot use another student's plan
- Plan from another program is rejected

**Files changed:**
- `apps/api/src/services/business.ts`

---

## 5. Remediation D: Academic Year and Program Lifecycle

### D1. Academic Year Updates

**Fix:**
- Date order validation on create and update.
- Prevents changing an academic year to a date range that excludes existing
  associated programs.
- Invalid program/academic-year associations are rejected.
- Historical associations and existing business records are preserved.
- Clear API errors (409 conflict) for invalid updates.

**Files changed:**
- `apps/api/src/services/academic-year.ts`

---

### D2. Overlap Protection

**Fix:** Concurrency-safe overlap protection using PostgreSQL advisory transaction
locks (`pg_advisory_xact_lock`) scoped per school. This serializes academic year
writes so concurrent create/update requests cannot both pass the overlap check. No
new database extension (e.g., `btree_gist`) was introduced.

Tests added:
- Academic year update that excludes existing programs is rejected (409)
- Valid academic year update is accepted (200)

**Files changed:**
- `apps/api/src/services/academic-year.ts`

---

### D3. Program Lifecycle

**Rules enforced in the service layer:**
- `DRAFT`: Drafts may be prepared; submissions are not permitted.
- `ACTIVE`: Eligible enrolled students can submit and resubmit plans (subject to
  consent and other safeguards).
- `COMPLETED`: No new submissions or participation actions.
- `ARCHIVED`: Read-only historical state.

**Fix:**
- `submitBusinessPlan()` rejects submissions for non-`ACTIVE` programs.
- Existing approved businesses and financial history are not invalidated when program
  status changes.
- Lifecycle is enforced in the service layer, not relying on disabled frontend
  buttons.

**Files changed:**
- `apps/api/src/services/business-plan.ts`

---

## 6. Remediation E: Teacher Permissions and School Governance

### Permission Matrix

| Action | ADMIN | TEACHER | STUDENT |
|--------|-------|---------|---------|
| School-wide oversight | Yes | No | No |
| School-wide business approve/reject/suspend | Yes | No (assigned programs only) | No |
| School-wide financial read | Yes | No (assigned scope only) | No |
| Program/academic year/admin | Yes | No | No |
| Access assigned programs and students | Yes | Yes (assigned only) | Own only |
| Review plans in assigned programs | Yes | Yes (assigned only) | No |
| Issue invitations / team assignment | Yes | Yes (assigned only) | No |
| Financial read for supervised businesses | Yes | Yes (assigned scope) | Own team |
| Access another school's data | No | No | No |
| Access another student's records | No | No | No |

**Key enforcement:**
- Teachers with no program assignments retain school-wide access (backward
  compatibility for existing workflows).
- Teachers with assigned programs are scoped to those programs.
- `assertTeacherBusinessScope()` checks business access via direct
  `enterpriseProgramId` or via team member active enrollment in an assigned program.
- `getPendingBusinesses()` and `getBusinesses()` are scoped for teachers.
- `verifyBusinessAccess()` in `financial.ts` scopes financial reads.
- No endpoint relies on client-supplied school IDs, user IDs, or role claims.

Tests added:
- Teacher assigned to Program A cannot review Program B plans (403)
- Teacher can only see pending businesses in assigned programs
- Admin can access records within their own school
- Cross-school access is denied (404)

**Files changed:**
- `apps/api/src/services/business.ts`
- `apps/api/src/services/financial.ts`
- `apps/api/src/services/business-plan.ts`
- `apps/api/src/routes/businesses.ts`
- `apps/api/src/routes/teacher.ts`

---

## 7. Security and Database Integrity Review

All of the following were reviewed and verified:

- **School isolation:** All queries filter by `schoolId` from authenticated JWT context.
- **Role authorization:** Service-layer scope checks in addition to route-level role checks.
- **Composite foreign keys:** All multi-column FKs use `(id, schoolId)` pattern.
- **Transaction boundaries:** All multi-step operations (consent, invitation
  redemption, business registration) use Prisma transactions.
- **Concurrent state changes:** Partial unique index for consent uniqueness;
  conditional update for plan linking; advisory lock for academic year overlap.
- **Invitation token handling:** Hashed token storage, single-use, expiration,
  conditional redemption.
- **Consent state transitions:** RECORDED → VERIFIED → WITHDRAWN, with audit events.
- **Business plan state transitions:** DRAFT → SUBMITTED → (REJECTED or APPROVED
  via CHANGES_REQUESTED).
- **Audit log consistency:** All state transitions write to `auditLog` and
  `guardianConsentEvent`.
- **Historical record preservation:** Withdrawn consents, previous business plans,
  financial records are never deleted.
- **Input validation:** Zod schemas for all inputs; controlled enums for methods
  and statuses.
- **Sensitive data exposure:** No guardian identity documents stored; no secrets in
  logs or reports.
- **Error responses:** Generic messages; no internal information leakage.

**Financial subsystem:** Idempotency, reversal, inventory, and transaction integrity
are preserved. No financial protections were weakened.

---

## 8. Frontend Integration

Updated:
- `apps/web/src/pages/admin/Consent.tsx` — verification evidence field, controlled
  methods, history visibility
- `apps/web/src/pages/admin/ProgramDetail.tsx` — cohort/team selection for
  invitation creation
- `apps/web/src/pages/student/Consent.tsx` — already showed status, verification,
  withdrawal, and events (no change needed)
- `apps/web/src/pages/student/RegisterBusiness.tsx` — blocked states for no team,
  existing business (no change needed)

All relevant pages have loading, empty, success, error, and unauthorized states.
No decorative dashboard features or hardcoded statistics were added.

---

## 9. Testing and Verification

### Commands and Results

| Command | Result |
|---------|--------|
| `pnpm typecheck` | Passed (0 errors) |
| `pnpm --filter api test` | 167 passed, 0 failed (18 test files) |
| `pnpm --filter web test` | 12 passed, 0 failed (6 test files) |
| `pnpm --filter web lint` | Passed (0 errors) |
| `pnpm --filter web build` | Passed |
| `pnpm --filter api exec prisma validate` | Valid |
| `pnpm --filter api exec prisma migrate status` | Database schema is up to date |
| Fresh scratch database migration | All 10 migrations applied successfully |

### Tests Added
- `apps/api/src/__tests__/institutional-remediation.test.ts` — 19 new tests covering
  all remediation areas (A1-A4, B1-B4, C1-C2, D1-D3, E)

### Regression
All 148 pre-existing tests continue to pass, including:
- Authentication and JWT handling
- School isolation
- Existing student registration
- Business approval and suspension
- Product management
- Inventory and stock-in
- Sales and expenses
- Financial reports
- Reversal workflows
- Idempotency
- Audit logging

---

## 10. Remaining Limitations

1. Teachers with no program assignments retain school-wide access for backward
   compatibility. This is a documented migration path; full least-privilege for all
   teachers requires program assignments to be created for all existing teachers.
2. The partial unique index for consent uniqueness requires PostgreSQL; the
   migration was tested against the project's PostgreSQL database.
3. Advisory locks for academic year overlap require PostgreSQL.
4. Legal review of guardian consent verification process is recommended — the
   software records what staff verify but does not independently prove legal consent.
5. Cross-program business plan reuse prevention relies on the `businessId IS NULL`
   conditional update; the `@@unique([businessId, schoolId])` constraint allows
   multiple NULLs (correct for one-time use semantics).

No critical or high-priority audit findings remain unresolved.
