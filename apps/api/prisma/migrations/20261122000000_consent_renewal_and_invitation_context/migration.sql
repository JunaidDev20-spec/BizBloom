-- Guardian consent lifecycle: support multiple consent cycles.
-- A withdrawn consent remains in its historical context; a new cycle can be
-- recorded for the same student and program.  Only one current (non-withdrawn)
-- consent may exist per (programId, studentId), enforced at database level by a
-- partial unique index so concurrent requests cannot create multiple current
-- records.

-- The application-level unique on (programId, studentId) is replaced by a
-- partial unique index that ignores withdrawn (historical) rows.
ALTER TABLE "GuardianConsent" DROP CONSTRAINT "GuardianConsent_programId_studentId_key";

-- Evidence reference captured at verification time (minimal, no identity documents).
ALTER TABLE "GuardianConsent" ADD COLUMN "verificationEvidence" TEXT;

-- Controlled set of verification methods.
ALTER TABLE "GuardianConsent" ADD CONSTRAINT "GuardianConsent_verification_method_check" CHECK (
  "verificationMethod" IS NULL OR "verificationMethod" IN (
    'GUARDIAN_CALL',
    'IN_PERSON',
    'ELECTRONIC_DECLARATION',
    'DOCUMENT_REVIEW',
    'OTHER'
  )
);

-- One current (non-withdrawn) consent per student and program.
CREATE UNIQUE INDEX "GuardianConsent_one_current_per_program_student"
  ON "GuardianConsent"("programId", "studentId")
  WHERE "status" <> 'WITHDRAWN';

-- Program invitations: establish school, program, academic year (via the
-- program) and cohort/team context so registration never yields a student
-- without cohort/team context when the invitation specifies one.
ALTER TABLE "ProgramInvitation" ADD COLUMN "cohortId" UUID NOT NULL;
ALTER TABLE "ProgramInvitation" ADD COLUMN "teamId" UUID;

ALTER TABLE "ProgramInvitation" ADD CONSTRAINT "ProgramInvitation_cohortId_schoolId_fkey"
  FOREIGN KEY ("cohortId", "schoolId") REFERENCES "Cohort"("id", "schoolId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProgramInvitation" ADD CONSTRAINT "ProgramInvitation_teamId_schoolId_fkey"
  FOREIGN KEY ("teamId", "schoolId") REFERENCES "Team"("id", "schoolId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "ProgramInvitation_schoolId_cohortId_idx" ON "ProgramInvitation"("schoolId", "cohortId");
