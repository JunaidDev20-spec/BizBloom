# Institutional Readiness Final Architecture

## Permission Matrix

| Action | ADMIN | TEACHER | STUDENT |
|--------|-------|---------|---------|
| School-wide institutional oversight | Yes | No | No |
| School-wide business approve/reject/suspend | Yes | No (assigned programs only) | No |
| School-wide financial read | Yes | No (assigned scope only) | No |
| Program, academic year, enrollment administration | Yes | No | No |
| Access assigned programs and associated students/businesses | Yes | Yes (assigned only) | Own only |
| Review plans in assigned programs | Yes | Yes (assigned only) | No |
| Issue invitations within authorized responsibilities | Yes | Yes (assigned only) | No |
| Manage team assignments within authorized responsibilities | Yes | Yes (assigned only) | No |
| Financial read for supervised businesses | Yes | Yes (assigned scope) | Own team |
| Access another school's data | No | No | No |
| Access another student's or team's records | No | No | No |

Teacher scoping: Teachers with assigned programs are scoped to businesses tied to
those programs (directly via `enterpriseProgramId`, or via a team member who is
actively enrolled in an assigned program). Teachers with no program assignments
retain school-wide access for backward compatibility.

---

## Consent Lifecycle and Renewal Model

### States
- `RECORDED`: Consent has been recorded by staff but not yet verified.
- `VERIFIED`: Consent has been verified by an authorized administrator or teacher
  with method and evidence reference recorded.
- `WITHDRAWN`: Consent has been withdrawn by staff with actor, timestamp, and
  reason recorded.

### Transitions
1. `RECORDED → VERIFIED`: Authorized staff verify via `verifyConsent()` with
   controlled method (`GUARDIAN_CALL`, `IN_PERSON`,
   `ELECTRONIC_DECLARATION`, `DOCUMENT_REVIEW`, `OTHER`) and minimal evidence
   reference. Requires `assertCanManage` (admin or assigned teacher).
2. `VERIFIED → WITHDRAWN`: Authorized staff withdraw via `withdrawConsent()` with
   reason. Requires `assertCanManage`.
3. `WITHDRAWN → RECORDED` (new cycle): A new consent record can be created after
   withdrawal. The previous record remains in `WITHDRAWN` state.

### Database Constraints
- Partial unique index:
  `GuardianConsent_one_current_per_program_student ON GuardianConsent(programId,
  studentId) WHERE status <> 'WITHDRAWN'`
- Only one current (non-withdrawn) consent per student and program.
- Historical withdrawn rows are preserved and do not block new consent cycles.
- `verificationEvidence` column stores minimal evidence reference (no identity
  documents).

### Audit
- All state transitions write to `guardianConsentEvent` and `auditLog`.
- Verifier, timestamp, method, and evidence are recorded at verification time.
- Withdrawal actor, timestamp, and reason are recorded.

---

## Invitation and Enrollment Lifecycle

### Invitation States
- `pending`: `redeemedAt IS NULL` and `expiresAt > now`
- `expired`: `expiresAt <= now` and `redeemedAt IS NULL`
- `redeemed`: `redeemedAt IS NOT NULL`

### Invitation Model
- `id`, `schoolId`, `programId`, `cohortId`, `teamId` (optional), `tokenHash`
  (unique), `expiresAt`, `redeemedAt`, `createdAt`, `createdById`
- Foreign keys: `(schoolId)` → School, `(programId, schoolId)` → EnterpriseProgram,
  `(cohortId, schoolId)` → Cohort, `(teamId, schoolId)` → Team,
  `(createdById, schoolId)` → User

### Redemption (Atomic Transaction)
1. Validate token hash against stored hash
2. Validate expiry (`expiresAt > now`)
3. Validate school/program/cohort compatibility
4. Verify not already redeemed (`redeemedAt IS NULL`)
5. Create student account (role: STUDENT)
6. Create program enrollment (status: ACTIVE)
7. Create team membership if teamId specified
8. Mark invitation as redeemed (`redeemedAt = now`)

If any step fails, the entire transaction rolls back.

### Enrollment
- Student is enrolled in the program specified by the invitation.
- Student is assigned to the team specified by the invitation (if any).
- If no team is specified, the student cannot proceed to business registration
  until a teacher assigns a team.

---

## Team Assignment Model

- Teams belong to a cohort and school (`team.cohortId`, `team.schoolId`).
- Team members belong to a team, cohort, school, and user
  (`@@unique([cohortId, userId])` — one membership per student per cohort).
- Teachers can assign students to teams within their assigned program/cohort.
- A student can belong to only one team per cohort.

---

## Business Plan Registration Lifecycle

### Plan States
- `DRAFT`: Prepared but not submitted.
- `SUBMITTED`: Submitted for review.
- `CHANGES_REQUESTED`: Teacher requested changes; student can resubmit.
- `APPROVED`: Teacher approved; can be used to register one business.
- `REJECTED`: Rejected; cannot be used.

### One-Time Registration
- One approved plan may register at most one operational business.
- Atomic conditional update:
  `UPDATE businessPlan SET businessId = ? WHERE id = ? AND businessId IS NULL`
- Business creation and plan linking succeed or fail together (single transaction).
- Student must have active program enrollment in the plan's program.
- Team/cohort context must be compatible with the approved plan.
- Mismatched school, program, student, and team relationships are rejected.

---

## Academic Year and Program Lifecycle

### Academic Year States
- `UPCOMING`: Before start date.
- `ACTIVE`: Current academic year.
- `COMPLETED`: After end date.

### Program States
- `DRAFT`: Configuration; drafts may be prepared; submissions not permitted.
- `ACTIVE`: Eligible enrolled students can submit and resubmit plans.
- `COMPLETED`: No new submissions or participation actions.
- `ARCHIVED`: Read-only historical state.

### Validation
- Date order: startDate < endDate.
- Academic year date changes cannot exclude existing associated programs.
- Program dates must fall within academic year dates.
- Overlap protection: per-school `pg_advisory_xact_lock` serializes academic year
  writes to prevent concurrent overlap bypass.

---

## Database Constraints and Transaction Boundaries

### Partial Unique Indexes
- `GuardianConsent_one_current_per_program_student` — one current consent per
  student/program (excludes withdrawn).

### Unique Constraints
- `ProgramInvitation.tokenHash` — unique token hash.
- `TeamMember(cohortId, userId)` — one membership per student per cohort.
- `Business(teamId, schoolId)` — one business per team per school.
- `BusinessPlan(businessId, schoolId)` — one business per plan (allows multiple
  NULLs for unlinked plans).

### Foreign Keys (Composite)
- All multi-column relations use `(id, schoolId)` pattern for school isolation.

### Transaction Boundaries
- `recordConsent()`: consent + event + audit log in one transaction.
- `verifyConsent()`: plan update + event + audit log in one transaction.
- `withdrawConsent()`: consent update + event + audit log in one transaction.
- `registerStudent()`: user + enrollment + team membership + invitation redeem in
  one transaction.
- `createBusiness()`: business + plan link + status event + audit log in one
  transaction.
- `submitBusinessPlan()`: plan update + consent check + status event + audit log
  in one transaction.
- `approveBusinessTx()` / `rejectBusinessTx()` / `suspendBusinessTx()`: business
  update + status event + audit log in one transaction.

### Concurrency Protection
- Consent uniqueness: partial unique index + application conflict check (`P2002`).
- Plan one-time use: conditional update (`businessId IS NULL`).
- Academic year overlap: per-school `pg_advisory_xact_lock`.
