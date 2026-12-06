import { z } from "zod";

const uuid = z.string().uuid();
const requiredText = (max = 4000) => z.string().trim().min(1).max(max);
const optionalText = (max = 4000) => z.string().trim().max(max).optional();

export const academicYearStatusSchema = z.enum(["UPCOMING", "ACTIVE", "COMPLETED"]);
export const enterpriseProgramStatusSchema = z.enum(["DRAFT", "ACTIVE", "COMPLETED", "ARCHIVED"]);
export const businessPlanStatusSchema = z.enum([
  "DRAFT",
  "SUBMITTED",
  "CHANGES_REQUESTED",
  "APPROVED",
  "REJECTED",
]);
export const guardianConsentStatusSchema = z.enum(["RECORDED", "VERIFIED", "WITHDRAWN"]);

export const guardianConsentVerificationMethodSchema = z.enum([
  "GUARDIAN_CALL",
  "IN_PERSON",
  "ELECTRONIC_DECLARATION",
  "DOCUMENT_REVIEW",
  "OTHER",
]);

export type GuardianConsentVerificationMethod = z.infer<
  typeof guardianConsentVerificationMethodSchema
>;

export const createAcademicYearSchema = z
  .object({
    name: requiredText(128),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
  })
  .refine((value) => new Date(value.endDate) >= new Date(value.startDate), {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export type CreateAcademicYearInput = z.infer<typeof createAcademicYearSchema>;

export const updateAcademicYearSchema = z
  .object({
    name: z.string().trim().min(1).max(128).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    status: academicYearStatusSchema.optional(),
  })
  .refine(
    (value) =>
      !value.startDate ||
      !value.endDate ||
      new Date(value.endDate) >= new Date(value.startDate),
    {
      message: "End date must be on or after start date",
      path: ["endDate"],
    },
  );

export type UpdateAcademicYearInput = z.infer<typeof updateAcademicYearSchema>;

export const createEnterpriseProgramSchema = z
  .object({
    academicYearId: uuid,
    name: requiredText(160),
    description: optionalText(2000),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
    participationRules: optionalText(2000),
    schoolPolicy: optionalText(2000),
    requireGuardianConsent: z.boolean().default(true),
  })
  .refine((value) => new Date(value.endDate) >= new Date(value.startDate), {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export type CreateEnterpriseProgramInput = z.infer<typeof createEnterpriseProgramSchema>;

export const updateEnterpriseProgramSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    description: optionalText(2000),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    participationRules: optionalText(2000),
    schoolPolicy: optionalText(2000),
    requireGuardianConsent: z.boolean().optional(),
  })
  .refine(
    (value) =>
      !value.startDate ||
      !value.endDate ||
      new Date(value.endDate) >= new Date(value.startDate),
    {
      message: "End date must be on or after start date",
      path: ["endDate"],
    },
  );

export type UpdateEnterpriseProgramInput = z.infer<typeof updateEnterpriseProgramSchema>;

export const updateEnterpriseProgramStatusSchema = z.object({
  status: enterpriseProgramStatusSchema,
});

export type UpdateEnterpriseProgramStatusInput = z.infer<
  typeof updateEnterpriseProgramStatusSchema
>;

export const assignTeacherSchema = z.object({
  teacherId: uuid,
});

export type AssignTeacherInput = z.infer<typeof assignTeacherSchema>;

export const enrollStudentSchema = z.object({
  studentId: uuid,
});

export type EnrollStudentInput = z.infer<typeof enrollStudentSchema>;

export const createProgramInvitationSchema = z.object({
  cohortId: uuid,
  teamId: z.string().uuid().optional(),
  expiresInHours: z.number().int().min(1).max(720).default(72),
});

export type CreateProgramInvitationInput = z.infer<
  typeof createProgramInvitationSchema
>;

const moneyPaise = z.number().int().min(0).max(2_000_000_000);

export const businessPlanInputSchema = z.object({
  programId: uuid,
  name: requiredText(256),
  description: optionalText(2000),
  productOrService: requiredText(2000),
  targetCustomers: requiredText(2000),
  problemNeed: requiredText(2000),
  valueProposition: requiredText(2000),
  estimatedInvestmentPaise: moneyPaise.optional(),
  expectedSellingPricePaise: moneyPaise.optional(),
  estimatedCostPaise: moneyPaise.optional(),
  expectedRevenuePaise: moneyPaise.optional(),
  objectives: requiredText(2000),
  teamResponsibilities: requiredText(2000),
});

export type BusinessPlanInput = z.infer<typeof businessPlanInputSchema>;

export const reviewBusinessPlanSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT", "REQUEST_CHANGES"]),
  feedback: z.string().trim().max(4000).optional(),
});

export type ReviewBusinessPlanInput = z.infer<typeof reviewBusinessPlanSchema>;

export const recordGuardianConsentSchema = z.object({
  programId: uuid,
  studentId: uuid,
  purpose: requiredText(2000),
  policyVersion: requiredText(100),
});

export type RecordGuardianConsentInput = z.infer<typeof recordGuardianConsentSchema>;

export const verifyGuardianConsentSchema = z.object({
  verificationMethod: guardianConsentVerificationMethodSchema,
  verificationEvidence: z.string().trim().min(1).max(2000).optional(),
});

export type VerifyGuardianConsentInput = z.infer<typeof verifyGuardianConsentSchema>;

export const withdrawGuardianConsentSchema = z.object({
  reason: requiredText(2000),
});

export type WithdrawGuardianConsentInput = z.infer<typeof withdrawGuardianConsentSchema>;