# Institutional Readiness Remaining Work

## Mandatory completion status

No mandatory institutional readiness work remains. The implementation report records the final verdict as:

INSTITUTIONAL READINESS — COMPLETE

## Deferred operational items

These items are not required for the institutional readiness phase and do not block completion.

1. **Admin user provisioning UI**
   - Admin accounts are created through `pnpm --filter api db:seed` or direct database provisioning.
   - A future phase can add admin-managed staff accounts and role assignment.

2. **Academic year edit UI**
   - The API supports `PATCH /api/admin/academic-years/:id`.
   - The admin UI currently supports create, list, and activate.

3. **Teacher consent management UI**
   - Assigned teachers can record, verify, and withdraw consent through the API.
   - The current consent form is administrator-facing.

4. **Bulk enrollment and invitation management**
   - Current enrollment is individual.
   - Bulk import, CSV enrollment, and invitation expiry dashboards can be added later.

5. **Notification and guardian communication**
   - No email, SMS, or guardian contact workflow is implemented.
   - The system intentionally stores no guardian contact details.

6. **Legal and policy review**
   - Guardian-facing consent wording, retention periods, withdrawal procedures, and school responsibilities require institutional legal review.
   - This implementation does not claim Indian child-data legal compliance.

7. **Admin review of business plans**
   - Admins can view all business plans for oversight.
   - Review actions are intentionally restricted to assigned teachers.

8. **Institutional analytics**
   - The dashboard provides counts and participation status.
   - Deeper cohort, program, and consent analytics can be added without changing the authorization model.

## Non-blocking technical notes

- Prisma emits three non-blocking `SetNull` warnings for optional composite relations. These are intentional and preserve historical plans when a business, academic year, or program is deleted.
- The admin dashboard is authoritative because it reads backend aggregates; no financial totals are calculated in the frontend.
- Existing financial, reversal, suspension, idempotency, inventory, and school-isolation tests continue to pass.