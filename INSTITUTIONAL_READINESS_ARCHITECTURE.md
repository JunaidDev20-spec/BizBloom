# Institutional Readiness Architecture

## Product architecture

Institutional readiness is an additive layer over the existing school, cohort, team, business, product, inventory, sales, expense, reversal, audit, and idempotency systems.

- School administrators manage academic years, enterprise programs, teacher assignments, program enrollments, program invitations, guardian consent, and institutional oversight.
- Teachers manage cohorts and teams as before, review business plans for assigned programs, and manage consent for assigned programs.
- Students use their existing team-based business workflow and additionally create business plans and view consent records for programs they are enrolled in.
- A student business plan can be approved independently of an operational business. When the student registers a business with an approved plan, the business is created as `APPROVED` and linked to the plan. This is the only integration point between plan approval and business approval; it does not create sales, products, stock, expenses, or financial records.
- Existing financial behavior remains authoritative in the API. The administrator dashboard only reads backend aggregates and does not calculate financial totals in the browser.

## Authorization matrix

| Capability | ADMIN | TEACHER | STUDENT |
| --- | --- | --- | --- |
| School-wide institutional dashboard | Yes | No | No |
| Academic year create/read/update/activate | Yes | No | No |
| Enterprise program create/read/update/status | Yes | Assigned programs only | Enrolled or active programs only |
| Teacher assignment management | Yes | No | No |
| Program enrollment management | Yes | No | No |
| Program invitation creation | Yes | No | No |
| Program self-registration via invitation | No | No | Yes, using a valid one-time token |
| View assigned program enrollments | Yes | Assigned programs only | No |
| Business plan create/save/submit | No | No | Own enrolled programs only |
| Business plan review | No | Assigned programs only | No |
| Business plan oversight list | Yes | Assigned programs only | Own plans only |
| Guardian consent record/verify/withdraw | Yes | Assigned programs only | No |
| Guardian consent view | All school records | Assigned programs only | Own records only |
| Business approval/rejection | Yes | School-wide | No |
| Business suspension | Yes | School-wide | No |
| Financial reads | School-wide | School-wide | Own team businesses only |
| Existing financial mutations | No | No | Own team businesses only |

All authorization checks apply a `schoolId` predicate from the authenticated JWT. The API never accepts a school ID from the request body for these institutional operations. Cross-school IDs resolve as not found.

## Database design

New enums:

- `UserRole.ADMIN`
- `AcademicYearStatus`: `UPCOMING`, `ACTIVE`, `COMPLETED`
- `EnterpriseProgramStatus`: `DRAFT`, `ACTIVE`, `COMPLETED`, `ARCHIVED`
- `ProgramEnrollmentStatus`: `ACTIVE`, `WITHDRAWN`, `COMPLETED`
- `BusinessPlanStatus`: `DRAFT`, `SUBMITTED`, `CHANGES_REQUESTED`, `APPROVED`, `REJECTED`
- `GuardianConsentStatus`: `RECORDED`, `VERIFIED`, `WITHDRAWN`
- `GuardianConsentEventType`: `RECORDED`, `VERIFIED`, `WITHDRAWN`

New models:

- `AcademicYear`
- `EnterpriseProgram`
- `TeacherProgramAssignment`
- `ProgramEnrollment`
- `ProgramInvitation`
- `BusinessPlan`
- `GuardianConsent`
- `GuardianConsentEvent`

Business additions:

- `academicYearId`
- `enterpriseProgramId`

Important constraints and indexes:

- `AcademicYear` is unique by `(schoolId, name)` and has a partial unique index that permits at most one `ACTIVE` year per school.
- `AcademicYear` and `EnterpriseProgram` reject invalid date ranges with database check constraints.
- `EnterpriseProgram` is unique by `(schoolId, academicYearId, name)` and is scoped to its academic year.
- `TeacherProgramAssignment` is unique by `(programId, teacherId)`.
- `ProgramEnrollment` has a partial unique index that permits at most one `ACTIVE` enrollment per `(programId, studentId)`.
- `ProgramInvitation.tokenHash` is unique and one-time redemption is enforced transactionally.
- `BusinessPlan` is unique by `(programId, studentId)` and links optionally to a business.
- `GuardianConsent` is unique by `(programId, studentId)`.
- `GuardianConsentEvent` stores the append-only consent history.
- All institutional tables carry school-scoped composite foreign keys and indexes.
- `BusinessPlan` amount fields reject negative values with a database check constraint.

Historical preservation:

- Enrollment withdrawal updates status and timestamps; it does not delete the enrollment row.
- Program status changes are audited; archived programs are not edited.
- Business plan reviews update status, reviewer, timestamp, and feedback; audit records are written in the same transaction.
- Consent withdrawal updates status and appends a `GuardianConsentEvent`; it never deletes financial records.
- Teacher assignment removal deletes the assignment row but writes a `DELETE` audit record.

Migration:

- `apps/api/prisma/migrations/20261121160000_institutional_readiness/migration.sql`

Prisma validation emits three non-blocking warnings for `onDelete: SetNull` on optional composite relations. The schema is valid, and the migration intentionally uses `SET NULL` so deleting a business or academic year does not destroy historical plans.

## API surface

### Administration

- `GET /api/admin/dashboard`
- `GET /api/admin/academic-years`
- `POST /api/admin/academic-years`
- `GET /api/admin/academic-years/:id`
- `PATCH /api/admin/academic-years/:id`
- `POST /api/admin/academic-years/:id/activate`
- `GET /api/admin/students`
- `GET /api/admin/teachers`
- `GET /api/admin/programs`
- `POST /api/admin/programs`
- `GET /api/admin/programs/:id`
- `PATCH /api/admin/programs/:id`
- `POST /api/admin/programs/:id/status`
- `GET /api/admin/programs/:id/teachers`
- `GET /api/admin/programs/:id/assignments`
- `POST /api/admin/programs/:id/assignments`
- `DELETE /api/admin/programs/:id/assignments/:teacherId`
- `GET /api/admin/programs/:id/students`
- `GET /api/admin/programs/:id/enrollments`
- `POST /api/admin/programs/:id/enrollments`
- `POST /api/admin/programs/:id/enrollments/:enrollmentId/withdraw`
- `POST /api/admin/programs/:id/invitations`
- `GET /api/admin/programs/:id/plans`

### Programs

- `GET /api/programs`
- `GET /api/programs/:id`
- `GET /api/programs/:id/enrollments`

### Business plans

- `GET /api/business-plans/mine`
- `POST /api/business-plans`
- `POST /api/business-plans/:id/submit`
- `GET /api/business-plans`
- `GET /api/business-plans/:id`
- `POST /api/business-plans/:id/review`

### Guardian consent

- `GET /api/consent/mine`
- `GET /api/consent`
- `POST /api/consent`
- `POST /api/consent/:id/verify`
- `POST /api/consent/:id/withdraw`
- `GET /api/consent/:id`

### Existing integration points

- `POST /api/auth/register-student` now accepts a program invitation token and creates an active program enrollment.
- `POST /api/businesses` accepts optional `businessPlanId`. An approved plan is required, the student must be actively enrolled in the plan's program, and the resulting business is `APPROVED` and linked to the plan.
- `POST /api/businesses/:id/approve`, `POST /api/businesses/:id/reject`, `POST /api/teacher/businesses/:id/suspend`, and pending business/audit reads accept `ADMIN` in addition to `TEACHER`.

## Frontend structure

- `apps/web/src/pages/admin/Dashboard.tsx`
- `apps/web/src/pages/admin/AcademicYears.tsx`
- `apps/web/src/pages/admin/Programs.tsx`
- `apps/web/src/pages/admin/ProgramDetail.tsx`
- `apps/web/src/pages/admin/Proposals.tsx`
- `apps/web/src/pages/admin/Consent.tsx`
- `apps/web/src/pages/teacher/Programs.tsx`
- `apps/web/src/pages/teacher/BusinessPlans.tsx`
- `apps/web/src/pages/student/BusinessPlan.tsx`
- `apps/web/src/pages/student/Consent.tsx`

Navigation is role-aware in `apps/web/src/components/Layout.tsx`. Login and role redirects support `ADMIN`, `TEACHER`, and `STUDENT`.

## Verification

- `pnpm typecheck` passed.
- `pnpm --filter api test` passed.
- `pnpm --filter web test` passed.
- `pnpm --filter web lint` passed.
- `pnpm --filter web build` passed.
- `pnpm --filter api exec prisma validate` passed with three non-blocking `SetNull` warnings.
- `pnpm --filter api exec prisma migrate status` reports 9 migrations and an up-to-date database.
- `pnpm --filter api exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script` returns an empty migration.
- A fresh scratch database was created and all 9 migrations were applied successfully.

## Roadmap status

Institutional readiness is implemented. Deferred, non-blocking operational items are tracked in `INSTITUTIONAL_READINESS_REMAINING_WORK.md`.