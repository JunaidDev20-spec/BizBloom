# Institutional Readiness Final Remaining Work

## Summary

All critical and high-priority audit findings have been resolved. No critical or
high-priority findings remain.

## Outstanding Work (Low / Medium Priority Only)

| Item | Severity | Rationale | Operational Dependency | Legal/Institutional Review |
|------|----------|-----------|----------------------|---------------------------|
| Teacher program assignment backfill | Medium | Teachers without program assignments retain school-wide access for backward compatibility. Full least-privilege requires all teachers to be assigned to programs. | School administrators must create `TeacherProgramAssignment` records for existing teachers. | No |
| Legal review of guardian consent verification | Medium | Software records what staff verify but does not independently prove legal consent or guardian identity. | Institutional counsel should review the verification workflow and evidence requirements. | Yes — recommended |
| Frontend teacher assignment workflow UI | Low | Teacher-facing team assignment and invitation management UI exists but could be enhanced with additional UX polish. | None | No |
| E2E browser-based tests | Low | Backend API tests cover all remediation scenarios. Browser-based E2E tests (e.g., Playwright) would provide additional confidence. | None | No |
| Multi-region deployment testing | Low | Database constraints (partial unique index, advisory locks) tested on single PostgreSQL instance. | Deployment to staging/production. | No |

## Confirmation

**No critical or high-priority audit findings remain unresolved.**

All four mandatory technical remediation areas (A: Guardian consent lifecycle,
B: Program invitation/enrollment/team assignment, C: One-time business plan
registration, D: Academic year/program lifecycle consistency) are implemented.

Teacher permissions follow the documented least-privilege policy.

Database constraints protect important invariants:
- Partial unique index for consent uniqueness
- Conditional update for plan one-time use
- Advisory lock for academic year overlap
- Composite foreign keys for school isolation

Concurrency scenarios are tested (consent renewal, plan registration, invitation
redemption, academic year overlap).

Existing financial functionality remains intact (all financial tests pass).

Fresh database migration succeeds (verified on scratch database).

Documentation reflects the actual implementation.

## Git Status

Branch: `remediation/institutional-readiness`

Working tree contains:
- Schema changes in `apps/api/prisma/schema.prisma`
- New migration: `apps/api/prisma/migrations/20261122000000_consent_renewal_and_invitation_context/`
- Service, route, and frontend changes
- New test file: `apps/api/src/__tests__/institutional-remediation.test.ts`
- Three new documentation files (this report, final architecture, this remaining work)
