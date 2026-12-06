import prisma from "../lib/prisma.js";
import { notFound, forbidden, conflict, badRequest } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";
import type { Prisma } from "@prisma/client";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";

const GUARDIAN_CONSENT_UNIQUE_VIOLATION = "P2002";

async function assertCanManage(
  schoolId: string,
  role: string,
  userId: string,
  programId: string,
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true, status: true },
  });
  if (!program) throw notFound("Program not found");
  if (role === "ADMIN") return program;
  if (role === "TEACHER") {
    const assignment = await prisma.teacherProgramAssignment.findUnique({
      where: { programId_teacherId: { programId, teacherId: userId } },
      select: { id: true },
    });
    if (!assignment) throw forbidden("You are not assigned to this program");
    return program;
  }
  throw forbidden("Only administrators and assigned teachers can manage consent");
}

export async function recordConsent(
  schoolId: string,
  actorId: string,
  role: string,
  data: {
    programId: string;
    studentId: string;
    purpose: string;
    policyVersion: string;
  },
) {
  if (!data.purpose.trim()) throw badRequest("Consent purpose is required");
  if (!data.policyVersion.trim()) throw badRequest("Policy version is required");

  await assertCanManage(schoolId, role, actorId, data.programId);

  const student = await prisma.user.findUnique({
    where: { id_schoolId: { id: data.studentId, schoolId } },
    select: { id: true, role: true, status: true },
  });
  if (!student) throw notFound("Student not found");
  if (student.role !== "STUDENT") throw badRequest("Consent can only be recorded for students");
  if (student.status !== "ACTIVE") throw conflict("This student is not active");

  const enrollment = await prisma.programEnrollment.findFirst({
    where: {
      schoolId,
      programId: data.programId,
      studentId: data.studentId,
      status: "ACTIVE",
    },
    select: { id: true },
  });
  if (!enrollment) throw conflict("Student is not actively enrolled in this program");

  const current = await prisma.guardianConsent.findFirst({
    where: {
      schoolId,
      programId: data.programId,
      studentId: data.studentId,
      status: { not: "WITHDRAWN" },
    },
    select: { id: true, status: true },
  });
  if (current) {
    throw conflict(
      "A current consent record already exists for this student and program",
    );
  }

  return prisma.$transaction(async (tx) => {
    let consent;
    try {
      consent = await tx.guardianConsent.create({
        data: {
          schoolId,
          programId: data.programId,
          studentId: data.studentId,
          status: "RECORDED",
          purpose: data.purpose.trim(),
          policyVersion: data.policyVersion.trim(),
          recordedById: actorId,
          recordedAt: new Date(),
        },
        include: { student: { select: { id: true, name: true, username: true } } },
      });
    } catch (err) {
      if (err instanceof PrismaClientKnownRequestError && err.code === GUARDIAN_CONSENT_UNIQUE_VIOLATION) {
        throw conflict("A current consent record already exists for this student and program");
      }
      throw err;
    }
    await tx.guardianConsentEvent.create({
      data: {
        schoolId,
        consentId: consent.id,
        event: "RECORDED",
        actorId,
        metadata: { purpose: consent.purpose, policyVersion: consent.policyVersion },
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "GUARDIAN_CONSENT",
      entityId: consent.id,
      metadata: {
        programId: data.programId,
        studentId: data.studentId,
        status: "RECORDED",
        policyVersion: consent.policyVersion,
      },
    });
    return consent;
  });
}

const VALID_VERIFICATION_METHODS = new Set([
  "GUARDIAN_CALL",
  "IN_PERSON",
  "ELECTRONIC_DECLARATION",
  "DOCUMENT_REVIEW",
  "OTHER",
]);

function assertValidVerification(method: string, evidence: string | undefined) {
  if (!method.trim()) throw badRequest("Verification method is required");
  if (!VALID_VERIFICATION_METHODS.has(method.trim())) {
    throw badRequest("Invalid verification method");
  }
  if (!evidence || !evidence.trim()) {
    throw badRequest("Verification evidence reference is required");
  }
  return { method: method.trim(), evidence: evidence.trim() };
}

export async function verifyConsent(
  schoolId: string,
  actorId: string,
  role: string,
  consentId: string,
  verificationMethod: string,
  verificationEvidence?: string,
) {
  const { method, evidence } = assertValidVerification(verificationMethod, verificationEvidence);

  const consent = await prisma.guardianConsent.findFirst({
    where: { id: consentId, schoolId },
    select: { id: true, status: true, programId: true },
  });
  if (!consent) throw notFound("Consent not found");
  await assertCanManage(schoolId, role, actorId, consent.programId);
  if (consent.status !== "RECORDED") {
    throw conflict("Only recorded consent can be verified");
  }

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.guardianConsent.updateMany({
      where: { id: consentId, schoolId, status: "RECORDED" },
      data: {
        status: "VERIFIED",
        verifiedAt: new Date(),
        verifiedById: actorId,
        verificationMethod: method,
        verificationEvidence: evidence,
      },
    });
    if (claimed.count === 0) throw conflict("Consent status changed before verification");
    await tx.guardianConsentEvent.create({
      data: {
        schoolId,
        consentId,
        event: "VERIFIED",
        actorId,
        metadata: { verificationMethod: method, verificationEvidence: evidence },
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "GUARDIAN_CONSENT",
      entityId: consentId,
      metadata: { event: "VERIFIED", status: "VERIFIED", verificationMethod: method },
    });
    return tx.guardianConsent.findUniqueOrThrow({
      where: { id_schoolId: { id: consentId, schoolId } },
    });
  });
}

export async function withdrawConsent(
  schoolId: string,
  actorId: string,
  role: string,
  consentId: string,
  reason: string,
) {
  if (!reason.trim()) throw badRequest("A withdrawal reason is required");

  const consent = await prisma.guardianConsent.findFirst({
    where: { id: consentId, schoolId },
    select: { id: true, status: true, programId: true },
  });
  if (!consent) throw notFound("Consent not found");
  await assertCanManage(schoolId, role, actorId, consent.programId);
  if (consent.status === "WITHDRAWN") throw conflict("Consent is already withdrawn");

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.guardianConsent.updateMany({
      where: { id: consentId, schoolId, status: { not: "WITHDRAWN" } },
      data: {
        status: "WITHDRAWN",
        withdrawnAt: new Date(),
        withdrawnById: actorId,
        withdrawalReason: reason.trim(),
      },
    });
    if (claimed.count === 0) throw conflict("Consent status changed before withdrawal");
    await tx.guardianConsentEvent.create({
      data: {
        schoolId,
        consentId,
        event: "WITHDRAWN",
        actorId,
        note: reason.trim(),
        metadata: { reason: reason.trim() },
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "GUARDIAN_CONSENT",
      entityId: consentId,
      metadata: {
        event: "WITHDRAWN",
        status: "WITHDRAWN",
        reason: reason.trim(),
        historicalFinancialRecordsRetained: true,
      },
    });
    return tx.guardianConsent.findUniqueOrThrow({
      where: { id_schoolId: { id: consentId, schoolId } },
    });
  });
}

export async function listConsents(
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

  return prisma.guardianConsent.findMany({
    where: {
      schoolId,
      ...(programIds ? { programId: { in: programIds } } : {}),
      ...(programId ? { programId } : {}),
    },
    include: {
      program: { select: { id: true, name: true, status: true } },
      student: { select: { id: true, name: true, username: true } },
      recordedBy: { select: { id: true, name: true, username: true } },
      verifiedBy: { select: { id: true, name: true, username: true } },
      withdrawnBy: { select: { id: true, name: true, username: true } },
      events: {
        include: { actor: { select: { id: true, name: true, username: true } } },
        orderBy: { occurredAt: "asc" },
      },
    },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getMyConsents(schoolId: string, studentId: string) {
  return prisma.guardianConsent.findMany({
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
      recordedBy: { select: { id: true, name: true, username: true } },
      verifiedBy: { select: { id: true, name: true, username: true } },
      withdrawnBy: { select: { id: true, name: true, username: true } },
      events: {
        include: { actor: { select: { id: true, name: true, username: true } } },
        orderBy: { occurredAt: "asc" },
      },
    },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getConsent(
  schoolId: string,
  role: string,
  userId: string,
  consentId: string,
) {
  const consent = await prisma.guardianConsent.findUnique({
    where: { id_schoolId: { id: consentId, schoolId } },
    include: {
      program: { select: { id: true, name: true, status: true } },
      student: { select: { id: true, name: true, username: true } },
      recordedBy: { select: { id: true, name: true, username: true } },
      verifiedBy: { select: { id: true, name: true, username: true } },
      withdrawnBy: { select: { id: true, name: true, username: true } },
      events: {
        include: { actor: { select: { id: true, name: true, username: true } } },
        orderBy: { occurredAt: "asc" },
      },
    },
  });
  if (!consent) throw notFound("Consent not found");
  if (role === "STUDENT" && consent.studentId !== userId) {
    throw forbidden("You can only view your own consent records");
  }
  if (role === "TEACHER") {
    const assignment = await prisma.teacherProgramAssignment.findUnique({
      where: { programId_teacherId: { programId: consent.programId, teacherId: userId } },
      select: { id: true },
    });
    if (!assignment) throw forbidden("You are not assigned to this program");
  }
  return consent;
}