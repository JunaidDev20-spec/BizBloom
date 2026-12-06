import prisma from "../lib/prisma.js";
import { notFound, forbidden, conflict, badRequest } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";
import { approveBusinessTx } from "./business.js";
import type { Prisma } from "@prisma/client";

type PlanData = {
  programId: string;
  name: string;
  description?: string;
  productOrService: string;
  targetCustomers: string;
  problemNeed: string;
  valueProposition: string;
  estimatedInvestmentPaise?: number;
  expectedSellingPricePaise?: number;
  estimatedCostPaise?: number;
  expectedRevenuePaise?: number;
  objectives: string;
  teamResponsibilities: string;
};

function requiredText(value: string, label: string) {
  if (!value || !value.trim()) throw badRequest(`${label} is required`);
}

export async function saveBusinessPlan(
  schoolId: string,
  studentId: string,
  data: PlanData,
) {
  requiredText(data.name, "Business name");
  requiredText(data.productOrService, "Product or service");
  requiredText(data.targetCustomers, "Target customers");
  requiredText(data.problemNeed, "Problem or need");
  requiredText(data.valueProposition, "Value proposition");
  requiredText(data.objectives, "Objectives");
  requiredText(data.teamResponsibilities, "Team responsibilities");

  return prisma.$transaction(async (tx) => {
    const program = await tx.enterpriseProgram.findUnique({
      where: { id_schoolId: { id: data.programId, schoolId } },
      select: { id: true, status: true, requireGuardianConsent: true },
    });
    if (!program) throw notFound("Program not found");

    const enrollment = await tx.programEnrollment.findFirst({
      where: { schoolId, programId: data.programId, studentId, status: "ACTIVE" },
      select: { id: true },
    });
    if (!enrollment) throw forbidden("You must be actively enrolled in this program");

    const existing = await tx.businessPlan.findUnique({
      where: { programId_studentId: { programId: data.programId, studentId } },
      select: { id: true, status: true },
    });
    if (existing && !["DRAFT", "CHANGES_REQUESTED"].includes(existing.status)) {
      throw conflict("This business plan has already been submitted or reviewed");
    }

    const values = {
      name: data.name.trim(),
      description: data.description?.trim() || null,
      productOrService: data.productOrService.trim(),
      targetCustomers: data.targetCustomers.trim(),
      problemNeed: data.problemNeed.trim(),
      valueProposition: data.valueProposition.trim(),
      estimatedInvestmentPaise: data.estimatedInvestmentPaise ?? null,
      expectedSellingPricePaise: data.expectedSellingPricePaise ?? null,
      estimatedCostPaise: data.estimatedCostPaise ?? null,
      expectedRevenuePaise: data.expectedRevenuePaise ?? null,
      objectives: data.objectives.trim(),
      teamResponsibilities: data.teamResponsibilities.trim(),
    };

    const plan = existing
      ? await tx.businessPlan.update({
          where: { id_schoolId: { id: existing.id, schoolId } },
          data: values,
        })
      : await tx.businessPlan.create({
          data: { schoolId, programId: data.programId, studentId, ...values, status: "DRAFT" },
        });

    await writeAuditTx(tx, {
      schoolId,
      actorId: studentId,
      action: existing ? "UPDATE" : "CREATE",
      entityType: "BUSINESS_PLAN",
      entityId: plan.id,
      metadata: { programId: data.programId, studentId, status: plan.status },
    });
    return plan;
  });
}

export async function getMyBusinessPlans(schoolId: string, studentId: string) {
  return prisma.businessPlan.findMany({
    where: { schoolId, studentId },
    include: {
      program: {
        select: {
          id: true,
          name: true,
          status: true,
          academicYear: { select: { id: true, name: true } },
        },
      },
      business: { select: { id: true, name: true, status: true } },
      reviewedBy: { select: { id: true, name: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getBusinessPlansForReview(
  schoolId: string,
  role: string,
  userId: string,
  programId?: string,
) {
  let programIds: string[] | undefined;
  if (role === "TEACHER") {
    const assignments = await prisma.teacherProgramAssignment.findMany({
      where: { schoolId, teacherId: userId },
      select: { programId: true },
    });
    programIds = assignments.map((a) => a.programId);
  }

  return prisma.businessPlan.findMany({
    where: {
      schoolId,
      ...(programIds ? { programId: { in: programIds } } : {}),
      ...(programId ? { programId } : {}),
    },
    include: {
      program: { select: { id: true, name: true, status: true } },
      student: { select: { id: true, name: true, username: true } },
      reviewedBy: { select: { id: true, name: true } },
      business: { select: { id: true, name: true, status: true } },
    },
    orderBy: { submittedAt: "desc", updatedAt: "desc" },
  });
}

export async function getBusinessPlan(
  schoolId: string,
  role: string,
  userId: string,
  id: string,
) {
  const plan = await prisma.businessPlan.findUnique({
    where: { id_schoolId: { id, schoolId } },
    include: {
      program: { select: { id: true, name: true, status: true } },
      student: { select: { id: true, name: true, username: true } },
      reviewedBy: { select: { id: true, name: true } },
      business: { select: { id: true, name: true, status: true } },
    },
  });
  if (!plan) throw notFound("Business plan not found");
  if (role === "STUDENT" && plan.studentId !== userId) {
    throw forbidden("You can only view your own business plans");
  }
  if (role === "TEACHER") {
    const assignment = await prisma.teacherProgramAssignment.findUnique({
      where: { programId_teacherId: { programId: plan.programId, teacherId: userId } },
      select: { id: true },
    });
    if (!assignment) throw forbidden("You are not assigned to this program");
  }
  return plan;
}

export async function submitBusinessPlan(
  schoolId: string,
  studentId: string,
  id: string,
) {
  return prisma.$transaction(async (tx) => {
    const plan = await tx.businessPlan.findFirst({
      where: { id, schoolId, studentId },
      include: {
        program: { select: { requireGuardianConsent: true, status: true } },
        student: { select: { id: true } },
      },
    });
    if (!plan) throw notFound("Business plan not found");
    if (!["DRAFT", "CHANGES_REQUESTED"].includes(plan.status)) {
      throw conflict("Only draft or change-requested plans can be submitted");
    }

    if (plan.program.status !== "ACTIVE") {
      throw conflict(
        `Business plans can only be submitted for an active program (current: ${plan.program.status})`,
      );
    }

    requiredText(plan.name, "Business name");
    requiredText(plan.productOrService, "Product or service");
    requiredText(plan.targetCustomers, "Target customers");
    requiredText(plan.problemNeed, "Problem or need");
    requiredText(plan.valueProposition, "Value proposition");
    requiredText(plan.objectives, "Objectives");
    requiredText(plan.teamResponsibilities, "Team responsibilities");

    if (plan.program.requireGuardianConsent) {
      const consent = await tx.guardianConsent.findFirst({
        where: {
          schoolId,
          programId: plan.programId,
          studentId,
          status: "VERIFIED",
        },
        select: { id: true, status: true, verifiedAt: true },
      });
      if (!consent) {
        throw conflict("Verified guardian consent is required before submission");
      }
    }

    const claimed = await tx.businessPlan.updateMany({
      where: {
        id,
        schoolId,
        studentId,
        status: { in: ["DRAFT", "CHANGES_REQUESTED"] },
      },
      data: { status: "SUBMITTED", submittedAt: new Date(), feedback: null },
    });
    if (claimed.count === 0) throw conflict("Business plan status changed before submission");

    await writeAuditTx(tx, {
      schoolId,
      actorId: studentId,
      action: "UPDATE",
      entityType: "BUSINESS_PLAN",
      entityId: id,
      metadata: { event: "SUBMITTED", status: "SUBMITTED", programId: plan.programId },
    });
    return tx.businessPlan.findUniqueOrThrow({
      where: { id_schoolId: { id, schoolId } },
    });
  });
}

export async function reviewBusinessPlan(
  schoolId: string,
  reviewerId: string,
  id: string,
  decision: "APPROVE" | "REJECT" | "REQUEST_CHANGES",
  feedback?: string,
) {
  if (decision !== "APPROVE" && !feedback?.trim()) {
    throw badRequest("Feedback is required for rejection or change requests");
  }

  return prisma.$transaction(async (tx) => {
    const plan = await tx.businessPlan.findFirst({
      where: { id, schoolId },
      include: {
        program: { select: { id: true } },
        business: { select: { id: true, status: true } },
      },
    });
    if (!plan) throw notFound("Business plan not found");

    const assignment = await tx.teacherProgramAssignment.findUnique({
      where: { programId_teacherId: { programId: plan.programId, teacherId: reviewerId } },
      select: { id: true },
    });
    if (!assignment) throw forbidden("You are not assigned to this program");

    if (plan.status !== "SUBMITTED") {
      throw conflict("Only submitted plans can be reviewed");
    }

    const nextStatus =
      decision === "APPROVE"
        ? "APPROVED"
        : decision === "REJECT"
          ? "REJECTED"
          : "CHANGES_REQUESTED";

    const claimed = await tx.businessPlan.updateMany({
      where: { id, schoolId, status: "SUBMITTED" },
      data: {
        status: nextStatus,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        feedback: feedback?.trim() || null,
      },
    });
    if (claimed.count === 0) throw conflict("Business plan status changed before review");

      if (decision === "APPROVE" && plan.business) {
        if (plan.business.status === "PENDING") {
          await approveBusinessTx(
            tx,
            schoolId,
            "TEACHER",
            plan.business.id,
            reviewerId,
            "Approved through the business plan review",
          );
        }
      }

    await writeAuditTx(tx, {
      schoolId,
      actorId: reviewerId,
      action: decision === "APPROVE" ? "APPROVE" : "REJECT",
      entityType: "BUSINESS_PLAN",
      entityId: id,
      metadata: {
        decision,
        status: nextStatus,
        programId: plan.programId,
        businessId: plan.business?.id ?? null,
        feedback: feedback?.trim() ?? null,
      },
    });

    return tx.businessPlan.findUniqueOrThrow({
      where: { id_schoolId: { id, schoolId } },
      include: { business: { select: { id: true, name: true, status: true } } },
    });
  });
}

export async function getConsentStatusForPlan(
  tx: Prisma.TransactionClient,
  schoolId: string,
  programId: string,
  studentId: string,
) {
  return tx.guardianConsent.findFirst({
    where: { schoolId, programId, studentId },
    select: { id: true, status: true, verifiedAt: true, withdrawnAt: true },
  });
}