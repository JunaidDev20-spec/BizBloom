ALTER TYPE "UserRole" ADD VALUE 'ADMIN';

CREATE TYPE "AcademicYearStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'COMPLETED');
CREATE TYPE "EnterpriseProgramStatus" AS ENUM ('DRAFT', 'ACTIVE', 'COMPLETED', 'ARCHIVED');
CREATE TYPE "ProgramEnrollmentStatus" AS ENUM ('ACTIVE', 'WITHDRAWN', 'COMPLETED');
CREATE TYPE "BusinessPlanStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED');
CREATE TYPE "GuardianConsentStatus" AS ENUM ('RECORDED', 'VERIFIED', 'WITHDRAWN');
CREATE TYPE "GuardianConsentEventType" AS ENUM ('RECORDED', 'VERIFIED', 'WITHDRAWN');

CREATE TABLE "AcademicYear" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" "AcademicYearStatus" NOT NULL DEFAULT 'UPCOMING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AcademicYear_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AcademicYear_schoolId_name_key" UNIQUE ("schoolId", "name"),
    CONSTRAINT "AcademicYear_id_schoolId_key" UNIQUE ("id", "schoolId")
);

CREATE TABLE "EnterpriseProgram" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" "EnterpriseProgramStatus" NOT NULL DEFAULT 'DRAFT',
    "participationRules" TEXT,
    "schoolPolicy" TEXT,
    "requireGuardianConsent" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EnterpriseProgram_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EnterpriseProgram_schoolId_academicYearId_name_key" UNIQUE ("schoolId", "academicYearId", "name"),
    CONSTRAINT "EnterpriseProgram_id_schoolId_key" UNIQUE ("id", "schoolId")
);

CREATE TABLE "TeacherProgramAssignment" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "programId" UUID NOT NULL,
    "teacherId" UUID NOT NULL,
    "assignedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeacherProgramAssignment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TeacherProgramAssignment_programId_teacherId_key" UNIQUE ("programId", "teacherId"),
    CONSTRAINT "TeacherProgramAssignment_id_schoolId_key" UNIQUE ("id", "schoolId")
);

CREATE TABLE "ProgramEnrollment" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "programId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "status" "ProgramEnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "enrolledById" UUID NOT NULL,
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    "withdrawnById" UUID,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "ProgramEnrollment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProgramEnrollment_id_schoolId_key" UNIQUE ("id", "schoolId")
);

CREATE TABLE "ProgramInvitation" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "programId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "redeemedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" UUID NOT NULL,

    CONSTRAINT "ProgramInvitation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProgramInvitation_tokenHash_key" UNIQUE ("tokenHash"),
    CONSTRAINT "ProgramInvitation_id_schoolId_key" UNIQUE ("id", "schoolId")
);

CREATE TABLE "BusinessPlan" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "programId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "businessId" UUID,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "productOrService" TEXT NOT NULL,
    "targetCustomers" TEXT NOT NULL,
    "problemNeed" TEXT NOT NULL,
    "valueProposition" TEXT NOT NULL,
    "estimatedInvestmentPaise" INTEGER,
    "expectedSellingPricePaise" INTEGER,
    "estimatedCostPaise" INTEGER,
    "expectedRevenuePaise" INTEGER,
    "objectives" TEXT NOT NULL,
    "teamResponsibilities" TEXT NOT NULL,
    "status" "BusinessPlanStatus" NOT NULL DEFAULT 'DRAFT',
    "submittedAt" TIMESTAMP(3),
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "feedback" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessPlan_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "BusinessPlan_programId_studentId_key" UNIQUE ("programId", "studentId"),
    CONSTRAINT "BusinessPlan_businessId_schoolId_key" UNIQUE ("businessId", "schoolId"),
    CONSTRAINT "BusinessPlan_id_schoolId_key" UNIQUE ("id", "schoolId")
);

CREATE TABLE "GuardianConsent" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "programId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "status" "GuardianConsentStatus" NOT NULL DEFAULT 'RECORDED',
    "purpose" TEXT NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedById" UUID NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "verifiedById" UUID,
    "verificationMethod" TEXT,
    "withdrawnAt" TIMESTAMP(3),
    "withdrawnById" UUID,
    "withdrawalReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuardianConsent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GuardianConsent_programId_studentId_key" UNIQUE ("programId", "studentId"),
    CONSTRAINT "GuardianConsent_id_schoolId_key" UNIQUE ("id", "schoolId")
);

CREATE TABLE "GuardianConsentEvent" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "consentId" UUID NOT NULL,
    "event" "GuardianConsentEventType" NOT NULL,
    "actorId" UUID NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "metadata" JSONB,

    CONSTRAINT "GuardianConsentEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GuardianConsentEvent_id_schoolId_key" UNIQUE ("id", "schoolId")
);

ALTER TABLE "Business" ADD COLUMN "academicYearId" UUID;
ALTER TABLE "Business" ADD COLUMN "enterpriseProgramId" UUID;

CREATE INDEX "AcademicYear_schoolId_status_idx" ON "AcademicYear"("schoolId", "status");
CREATE INDEX "EnterpriseProgram_schoolId_status_idx" ON "EnterpriseProgram"("schoolId", "status");
CREATE INDEX "EnterpriseProgram_academicYearId_idx" ON "EnterpriseProgram"("academicYearId");
CREATE INDEX "TeacherProgramAssignment_schoolId_teacherId_idx" ON "TeacherProgramAssignment"("schoolId", "teacherId");
CREATE INDEX "TeacherProgramAssignment_programId_idx" ON "TeacherProgramAssignment"("programId");
CREATE INDEX "ProgramEnrollment_schoolId_programId_status_idx" ON "ProgramEnrollment"("schoolId", "programId", "status");
CREATE INDEX "ProgramEnrollment_programId_studentId_idx" ON "ProgramEnrollment"("programId", "studentId");
CREATE INDEX "ProgramEnrollment_studentId_idx" ON "ProgramEnrollment"("studentId");
CREATE INDEX "ProgramInvitation_schoolId_programId_idx" ON "ProgramInvitation"("schoolId", "programId");
CREATE INDEX "ProgramInvitation_expiresAt_idx" ON "ProgramInvitation"("expiresAt");
CREATE INDEX "BusinessPlan_schoolId_status_idx" ON "BusinessPlan"("schoolId", "status");
CREATE INDEX "BusinessPlan_schoolId_programId_idx" ON "BusinessPlan"("schoolId", "programId");
CREATE INDEX "GuardianConsent_schoolId_programId_status_idx" ON "GuardianConsent"("schoolId", "programId", "status");
CREATE INDEX "GuardianConsent_studentId_idx" ON "GuardianConsent"("studentId");
CREATE INDEX "GuardianConsentEvent_schoolId_consentId_occurredAt_idx" ON "GuardianConsentEvent"("schoolId", "consentId", "occurredAt");
CREATE INDEX "Business_schoolId_academicYearId_enterpriseProgramId_idx" ON "Business"("schoolId", "academicYearId", "enterpriseProgramId");

CREATE UNIQUE INDEX "AcademicYear_one_active_per_school" ON "AcademicYear"("schoolId") WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX "ProgramEnrollment_one_active_per_program_student" ON "ProgramEnrollment"("programId", "studentId") WHERE "status" = 'ACTIVE';

ALTER TABLE "AcademicYear" ADD CONSTRAINT "AcademicYear_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AcademicYear" ADD CONSTRAINT "AcademicYear_dates_check" CHECK ("endDate" >= "startDate");
ALTER TABLE "EnterpriseProgram" ADD CONSTRAINT "EnterpriseProgram_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EnterpriseProgram" ADD CONSTRAINT "EnterpriseProgram_academicYearId_schoolId_fkey" FOREIGN KEY ("academicYearId", "schoolId") REFERENCES "AcademicYear"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EnterpriseProgram" ADD CONSTRAINT "EnterpriseProgram_dates_check" CHECK ("endDate" >= "startDate");

ALTER TABLE "TeacherProgramAssignment" ADD CONSTRAINT "TeacherProgramAssignment_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TeacherProgramAssignment" ADD CONSTRAINT "TeacherProgramAssignment_programId_schoolId_fkey" FOREIGN KEY ("programId", "schoolId") REFERENCES "EnterpriseProgram"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TeacherProgramAssignment" ADD CONSTRAINT "TeacherProgramAssignment_teacherId_schoolId_fkey" FOREIGN KEY ("teacherId", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TeacherProgramAssignment" ADD CONSTRAINT "TeacherProgramAssignment_assignedById_schoolId_fkey" FOREIGN KEY ("assignedById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProgramEnrollment" ADD CONSTRAINT "ProgramEnrollment_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProgramEnrollment" ADD CONSTRAINT "ProgramEnrollment_programId_schoolId_fkey" FOREIGN KEY ("programId", "schoolId") REFERENCES "EnterpriseProgram"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProgramEnrollment" ADD CONSTRAINT "ProgramEnrollment_studentId_schoolId_fkey" FOREIGN KEY ("studentId", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProgramEnrollment" ADD CONSTRAINT "ProgramEnrollment_enrolledById_schoolId_fkey" FOREIGN KEY ("enrolledById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProgramEnrollment" ADD CONSTRAINT "ProgramEnrollment_withdrawnById_schoolId_fkey" FOREIGN KEY ("withdrawnById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProgramInvitation" ADD CONSTRAINT "ProgramInvitation_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProgramInvitation" ADD CONSTRAINT "ProgramInvitation_programId_schoolId_fkey" FOREIGN KEY ("programId", "schoolId") REFERENCES "EnterpriseProgram"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProgramInvitation" ADD CONSTRAINT "ProgramInvitation_createdById_schoolId_fkey" FOREIGN KEY ("createdById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BusinessPlan" ADD CONSTRAINT "BusinessPlan_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BusinessPlan" ADD CONSTRAINT "BusinessPlan_programId_schoolId_fkey" FOREIGN KEY ("programId", "schoolId") REFERENCES "EnterpriseProgram"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BusinessPlan" ADD CONSTRAINT "BusinessPlan_studentId_schoolId_fkey" FOREIGN KEY ("studentId", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BusinessPlan" ADD CONSTRAINT "BusinessPlan_businessId_schoolId_fkey" FOREIGN KEY ("businessId", "schoolId") REFERENCES "Business"("id", "schoolId") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BusinessPlan" ADD CONSTRAINT "BusinessPlan_reviewedById_schoolId_fkey" FOREIGN KEY ("reviewedById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BusinessPlan" ADD CONSTRAINT "BusinessPlan_amounts_check" CHECK (
    ("estimatedInvestmentPaise" IS NULL OR "estimatedInvestmentPaise" >= 0) AND
    ("expectedSellingPricePaise" IS NULL OR "expectedSellingPricePaise" >= 0) AND
    ("estimatedCostPaise" IS NULL OR "estimatedCostPaise" >= 0) AND
    ("expectedRevenuePaise" IS NULL OR "expectedRevenuePaise" >= 0)
);

ALTER TABLE "GuardianConsent" ADD CONSTRAINT "GuardianConsent_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GuardianConsent" ADD CONSTRAINT "GuardianConsent_programId_schoolId_fkey" FOREIGN KEY ("programId", "schoolId") REFERENCES "EnterpriseProgram"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GuardianConsent" ADD CONSTRAINT "GuardianConsent_studentId_schoolId_fkey" FOREIGN KEY ("studentId", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GuardianConsent" ADD CONSTRAINT "GuardianConsent_recordedById_schoolId_fkey" FOREIGN KEY ("recordedById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GuardianConsent" ADD CONSTRAINT "GuardianConsent_verifiedById_schoolId_fkey" FOREIGN KEY ("verifiedById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GuardianConsent" ADD CONSTRAINT "GuardianConsent_withdrawnById_schoolId_fkey" FOREIGN KEY ("withdrawnById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GuardianConsentEvent" ADD CONSTRAINT "GuardianConsentEvent_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GuardianConsentEvent" ADD CONSTRAINT "GuardianConsentEvent_consentId_schoolId_fkey" FOREIGN KEY ("consentId", "schoolId") REFERENCES "GuardianConsent"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GuardianConsentEvent" ADD CONSTRAINT "GuardianConsentEvent_actorId_schoolId_fkey" FOREIGN KEY ("actorId", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Business" ADD CONSTRAINT "Business_academicYearId_schoolId_fkey" FOREIGN KEY ("academicYearId", "schoolId") REFERENCES "AcademicYear"("id", "schoolId") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Business" ADD CONSTRAINT "Business_enterpriseProgramId_schoolId_fkey" FOREIGN KEY ("enterpriseProgramId", "schoolId") REFERENCES "EnterpriseProgram"("id", "schoolId") ON DELETE SET NULL ON UPDATE CASCADE;