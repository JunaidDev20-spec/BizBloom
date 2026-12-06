# Institutional Readiness Implementation Report

## Executive summary

Institutional readiness is implemented as an additive layer on the existing YouthBiz financial and school tenancy systems. School administrators can manage academic years, enterprise programs, teacher assignments, program enrollments, program invitations, guardian consent, and institutional oversight. Teachers can review business plans and manage consent for programs assigned to them. Students can prepare and submit business plans, view consent history, and use an approved plan when registering an operational business.

The implementation preserves the existing financial subsystem. Plan approval does not create products, inventory, sales, expenses, or other financial records. When a student registers a business with an approved plan, the business is created as `APPROVED` and linked to the plan. All existing financial, reversal, suspension, idempotency, tenant-isolation, and audit rules remain in place.

## Inspected architecture

The implementation builds on the existing Prisma schema, JWT authentication, school-scoped composite keys, cohort/team membership, student invitations, business approval, product/inventory, sales, expenses, reversal requests, audit logging, and idempotency middleware.

Existing role checks were centralized in `apps/api/src/middleware/auth.ts`. The existing teacher and student role model was extended with `ADMIN`. School isolation remains enforced by the authenticated `schoolId` claim.

## Features delivered

### School Administrator role

- Added `ADMIN` to `UserRole`, JWT role handling, and frontend role types.
- Admin endpoints require `ADMIN` through `requireRole("ADMIN")`.
- Admin can access school-wide business lists, pending approvals, audit logs, and can approve, reject, or suspend businesses.
- Admin cannot act as a platform operator and receives no cross-school access.
- Seed now creates an `admin / admin123` account for the demo school.

### Academic years

- Create, read, update, and activate academic years.
- Date order and overlap validation in service and database check constraints.
- One active academic year per school enforced by a partial unique index.
- Activation moves any previous active year to `COMPLETED`.
- Academic years preserve program and business associations.

### Enterprise programs

- Create, read, update, and change status for programs.
- Program status lifecycle: `DRAFT` -> `ACTIVE` -> `COMPLETED` or `ARCHIVED`.
- Programs are tied to an academic year and school.
- Dates must fall within the academic year.
- Participation rules, school policy, and guardian-consent requirement are stored.
- Archived programs cannot be edited.

### Teacher assignments

- List eligible teachers and assign or remove teachers from programs.
- Assignment is unique per program and teacher.
- Only active teachers in the same school can be assigned.
- Teachers see only programs assigned to them.
- Assignment removal is audited and does not delete historical plans, enrollments, or financial records.

### Program-level student enrollment

- Admin can enroll active students in active programs.
- Duplicate active enrollment is rejected by service and partial unique index.
- Withdrawal sets `WITHDRAWN` and preserves the enrollment row.
- Program invitations use one-time hashed tokens and atomically create a student user and active enrollment.
- Existing cohort invitation flow remains unchanged.

### Business plan workflow

- Students create and save drafts, submit, view status and feedback, revise after changes are requested, and resubmit.
- Required fields include business name, description, product/service, target customers, problem/need, value proposition, investment, selling price, estimated costs, expected revenue, objectives, and team responsibilities.
- Status lifecycle: `DRAFT`, `SUBMITTED`, `CHANGES_REQUESTED`, `APPROVED`, `REJECTED`.
- Submission requires active enrollment and, when configured, recorded or verified guardian consent.
- Teachers assigned to the program can approve, reject with mandatory feedback, or request changes with mandatory feedback.
- Review transitions are conditional and transactional; duplicate or conflicting reviews are rejected.
- Reviewer, timestamp, and feedback are recorded and audited.
- Plan approval does not create financial records.

### Guardian consent

- Consent records store status, student, program, purpose, policy version, recording timestamp, recording actor, verification status/method, and withdrawal status/timestamp.
- New records are always `RECORDED`; they are never represented as verified by the recording action.
- Verification requires an explicit method.
- Withdrawal requires a reason and preserves the record and event history.
- Consent events provide an append-only history.
- Withdrawal does not delete historical financial records.
- Consent data is limited to the fields needed for participation; no guardian contact details are stored.
- Consent can be recorded, verified, and withdrawn by admins or teachers assigned to the program.

### Institutional dashboard

- Admin dashboard reads school-scoped backend aggregates only.
- It shows students, teachers, active academic year, active programs, teams, registered businesses, pending proposals, approved businesses, active enrollments, consent counts, and plan counts.
- The dashboard does not calculate authoritative financial values in the frontend.
- It includes loading, empty, error, and normal states.

### Integration with existing workflows

- `POST /api/auth/register-student` accepts program invitation tokens and creates active enrollments.
- `POST /api/businesses` accepts optional `businessPlanId`.
- A business registered with an approved plan is created as `APPROVED` and linked to the plan.
- Existing financial, product, sale, expense, reversal, idempotency, and suspension behavior is unchanged.
- Admin and teacher role checks were added where school-wide oversight is required.

## Database changes

Migration: `apps/api/prisma/migrations/20261121160000_institutional_readiness/migration.sql`

New tables:

- `AcademicYear`
- `EnterpriseProgram`
- `TeacherProgramAssignment`
- `ProgramEnrollment`
- `ProgramInvitation`
- `BusinessPlan`
- `GuardianConsent`
- `GuardianConsentEvent`

New columns on `Business`:

- `academicYearId`
- `enterpriseProgramId`

New enums:

- `AcademicYearStatus`
- `EnterpriseProgramStatus`
- `ProgramEnrollmentStatus`
- `BusinessPlanStatus`
- `GuardianConsentStatus`
- `GuardianConsentEventType`

Indexes and constraints include:

- One active academic year per school.
- One active enrollment per program and student.
- Unique program names per academic year.
- Unique teacher assignment per program.
- Unique program invitation token hash.
- Unique business plan per program and student.
- Unique guardian consent per program and student.
- Date-range check constraints for academic years and programs.
- Non-negative business plan amount constraints.
- School-scoped composite foreign keys and indexes.

Historical preservation is handled through status transitions, event records, and audit logs. Consent withdrawal and enrollment withdrawal never delete financial records.

## API and service changes

New API modules:

- `apps/api/src/routes/admin.ts`
- `apps/api/src/routes/programs.ts`
- `apps/api/src/routes/business-plans.ts`
- `apps/api/src/routes/consent.ts`

New service modules:

- `apps/api/src/services/academic-year.ts`
- `apps/api/src/services/program.ts`
- `apps/api/src/services/business-plan.ts`
- `apps/api/src/services/guardian-consent.ts`
- `apps/api/src/services/admin-dashboard.ts`

Modified services:

- `apps/api/src/services/invitation.ts`: program invitation registration and enrollment.
- `apps/api/src/services/business.ts`: approved-plan business registration and admin business oversight.
- `apps/api/src/middleware/auth.ts`: `ADMIN` role.
- `apps/api/src/routes/businesses.ts`, `apps/api/src/routes/teacher.ts`: admin access to existing oversight operations.

All new payloads are validated with Zod schemas in `packages/shared/src/schemas/institutional.ts`. Business creation now accepts `businessPlanId` through `packages/shared/src/schemas/business.ts`.

## Frontend changes

New administrator pages:

- Dashboard
- Academic years
- Enterprise programs
- Program detail with teacher assignments, enrollments, and invitations
- Business plans oversight
- Guardian consent

New teacher pages:

- My programs
- Business plan review

New student pages:

- Business plan
- Guardian consent

Updated:

- Role-aware navigation in `Layout.tsx`
- Login redirects and demo credentials
- Business registration integration with approved plans
- Student dashboard empty-state links to institutional pages

## Authorization and tenant isolation

- Every institutional service query uses the authenticated `schoolId`.
- Students can only access their own plans and consent records.
- Teachers can only access assigned programs.
- Admins can access all records in their own school.
- Cross-school IDs resolve as not found.
- The institutional test suite verifies admin/teacher/student access, cross-school denial, duplicate enrollment prevention, and plan review authorization.

## Consent safeguards

- Consent is not inferred from a declaration; recording creates `RECORDED`.
- Verification requires a method and is recorded separately.
- Withdrawal requires a reason and preserves history.
- Consent withdrawal does not delete financial records.
- No guardian contact information is stored.
- Only authorized school staff can manage consent.
- Participation restrictions can be configured per program.
- Legal review, guardian-facing wording, and school data-retention responsibilities remain operational requirements; this implementation does not claim legal compliance.

## Tests

New institutional backend test:

- `apps/api/src/__tests__/institutional-readiness.test.ts`

Coverage includes:

- Admin creates and activates an academic year.
- Admin creates and activates a program.
- Admin assigns a teacher.
- Admin creates a one-time program invitation.
- Student self-registers and is enrolled.
- Guardian consent is recorded and verified.
- Student creates and submits a business plan.
- Teacher requests changes.
- Student revises and resubmits.
- Teacher approves the plan.
- Plan approval creates no financial records.
- Student registers an approved business with the plan.
- Product, stock-in, and sale flows continue to work.
- Overlapping academic years are rejected.
- Duplicate active enrollment is rejected.
- Consent withdrawal preserves financial records.
- Teacher and student cannot access admin endpoints.
- Cross-school admin access is denied.

New frontend tests:

- `apps/web/src/pages/admin/Dashboard.test.tsx`
- `apps/web/src/pages/student/BusinessPlan.test.tsx`

Coverage includes dashboard loading, empty, error, active-year, and business-plan empty states.

## Exact commands and results

- `pnpm typecheck`: passed.
- `pnpm --filter api test`: 17 files, 148 tests passed.
- `pnpm --filter web test`: 6 files, 12 tests passed.
- `pnpm --filter web lint`: passed with no errors or warnings.
- `pnpm --filter web build`: passed.
- `pnpm --filter api exec prisma validate`: schema valid; three non-blocking `SetNull` warnings.
- `pnpm --filter api exec prisma migrate status`: 9 migrations; database up to date.
- `pnpm --filter api exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script`: empty migration.
- Fresh scratch database: all 9 migrations applied successfully.

## Limitations and deferred items

- Admin account provisioning is currently through the seed script; no admin user-management UI is included.
- Academic year editing exists in the API and service layer; the admin UI currently supports create and activate.
- Consent management UI is administrator-facing; assigned teachers can manage consent through the API.
- No bulk enrollment, notification, or guardian contact workflow is included.
- Indian child-data legal compliance is not claimed. Guardian-facing wording, legal review, retention policy, and school responsibilities require institutional sign-off.
- The Prisma `SetNull` warnings are intentional: optional links to academic years, programs, and businesses preserve historical plans when parents are deleted.

## Operational requirements

- Run `pnpm --filter api db:seed` to create the demo admin account.
- Configure institutional legal review and guardian consent wording before production use.
- Use synthetic or approved test data only.
- Do not run destructive database operations against production.
- Review consent retention and withdrawal procedures with school administrators.
- Monitor audit logs for consent, plan review, enrollment, and assignment changes.

## Final verdict

INSTITUTIONAL READINESS — COMPLETE