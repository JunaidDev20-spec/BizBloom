import crypto from "crypto";
import prisma from "../lib/prisma.js";
import { notFound, forbidden, conflict, badRequest } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";
import type { Prisma, EnterpriseProgramStatus } from "@prisma/client";

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function assertDateOrder(startDate: Date, endDate: Date) {
  if (endDate < startDate) {
    throw badRequest("End date must be on or after start date");
  }
}

export async function createProgram(
  schoolId: string,
  actorId: string,
  data: {
    academicYearId: string;
    name: string;
    description?: string;
    startDate: string;
    endDate: string;
    participationRules?: string;
    schoolPolicy?: string;
    requireGuardianConsent: boolean;
  },
) {
  const startDate = new Date(data.startDate);
  const endDate = new Date(data.endDate);
  assertDateOrder(startDate, endDate);

  const year = await prisma.academicYear.findUnique({
    where: { id_schoolId: { id: data.academicYearId, schoolId } },
    select: { id: true, startDate: true, endDate: true, status: true },
  });
  if (!year) throw notFound("Academic year not found");
  if (year.status === "COMPLETED") {
    throw conflict("Cannot create a program in a completed academic year");
  }
  if (startDate < year.startDate || endDate > year.endDate) {
    throw badRequest("Program dates must fall within the academic year");
  }

  const existing = await prisma.enterpriseProgram.findUnique({
    where: {
      schoolId_academicYearId_name: {
        schoolId,
        academicYearId: data.academicYearId,
        name: data.name,
      },
    },
    select: { id: true },
  });
  if (existing) throw conflict("A program with this name already exists in this academic year");

  return prisma.$transaction(async (tx) => {
    const program = await tx.enterpriseProgram.create({
      data: {
        schoolId,
        academicYearId: data.academicYearId,
        name: data.name,
        description: data.description ?? null,
        startDate,
        endDate,
        participationRules: data.participationRules ?? null,
        schoolPolicy: data.schoolPolicy ?? null,
        requireGuardianConsent: data.requireGuardianConsent,
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "ENTERPRISE_PROGRAM",
      entityId: program.id,
      metadata: { name: program.name, academicYearId: program.academicYearId, status: program.status },
    });
    return program;
  });
}

export async function getPrograms(schoolId: string, role: string, userId: string) {
  if (role === "ADMIN") {
    return prisma.enterpriseProgram.findMany({
      where: { schoolId },
      orderBy: { createdAt: "desc" },
      include: {
        academicYear: { select: { id: true, name: true, status: true } },
        _count: { select: { teacherAssignments: true, enrollments: true, businessPlans: true } },
      },
    });
  }

  if (role === "TEACHER") {
    const assignments = await prisma.teacherProgramAssignment.findMany({
      where: { schoolId, teacherId: userId },
      select: { programId: true },
    });
    return prisma.enterpriseProgram.findMany({
      where: { schoolId, id: { in: assignments.map((a) => a.programId) } },
      orderBy: { createdAt: "desc" },
      include: {
        academicYear: { select: { id: true, name: true, status: true } },
        _count: { select: { teacherAssignments: true, enrollments: true, businessPlans: true } },
      },
    });
  }

  const enrollments = await prisma.programEnrollment.findMany({
    where: { schoolId, studentId: userId, status: "ACTIVE" },
    select: { programId: true },
  });
  const programIds = enrollments.map((e) => e.programId);
  return prisma.enterpriseProgram.findMany({
    where: {
      schoolId,
      OR: [{ status: "ACTIVE" }, { id: { in: programIds } }],
    },
    orderBy: { createdAt: "desc" },
    include: {
      academicYear: { select: { id: true, name: true, status: true } },
      _count: { select: { teacherAssignments: true, enrollments: true, businessPlans: true } },
    },
  });
}

export async function getProgram(
  schoolId: string,
  id: string,
  role: string,
  userId: string,
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id, schoolId } },
    include: {
      academicYear: { select: { id: true, name: true, status: true } },
      _count: { select: { teacherAssignments: true, enrollments: true, businessPlans: true } },
    },
  });
  if (!program) throw notFound("Program not found");

  if (role === "ADMIN") return program;
  if (role === "TEACHER") {
    const assignment = await prisma.teacherProgramAssignment.findUnique({
      where: { programId_teacherId: { programId: id, teacherId: userId } },
      select: { id: true },
    });
    if (!assignment) throw forbidden("You are not assigned to this program");
    return program;
  }

  const enrollment = await prisma.programEnrollment.findFirst({
    where: { schoolId, programId: id, studentId: userId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!enrollment && program.status !== "ACTIVE") {
    throw forbidden("You do not have access to this program");
  }
  return program;
}

export async function updateProgram(
  schoolId: string,
  actorId: string,
  id: string,
  data: {
    name?: string;
    description?: string;
    startDate?: string;
    endDate?: string;
    participationRules?: string;
    schoolPolicy?: string;
    requireGuardianConsent?: boolean;
  },
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id, schoolId } },
    include: { academicYear: { select: { startDate: true, endDate: true } } },
  });
  if (!program) throw notFound("Program not found");
  if (program.status === "ARCHIVED") throw conflict("Archived programs cannot be edited");

  const startDate = data.startDate ? new Date(data.startDate) : program.startDate;
  const endDate = data.endDate ? new Date(data.endDate) : program.endDate;
  assertDateOrder(startDate, endDate);
  if (startDate < program.academicYear.startDate || endDate > program.academicYear.endDate) {
    throw badRequest("Program dates must fall within the academic year");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.enterpriseProgram.update({
      where: { id_schoolId: { id, schoolId } },
      data: {
        name: data.name ?? program.name,
        description: data.description ?? program.description,
        startDate,
        endDate,
        participationRules: data.participationRules ?? program.participationRules,
        schoolPolicy: data.schoolPolicy ?? program.schoolPolicy,
        requireGuardianConsent: data.requireGuardianConsent ?? program.requireGuardianConsent,
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "ENTERPRISE_PROGRAM",
      entityId: id,
      metadata: { name: updated.name, status: updated.status },
    });
    return updated;
  });
}

export async function updateProgramStatus(
  schoolId: string,
  actorId: string,
  id: string,
  status: EnterpriseProgramStatus,
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id, schoolId } },
  });
  if (!program) throw notFound("Program not found");

  const allowed: Record<EnterpriseProgramStatus, EnterpriseProgramStatus[]> = {
    DRAFT: ["ACTIVE", "ARCHIVED"],
    ACTIVE: ["COMPLETED", "ARCHIVED"],
    COMPLETED: ["ARCHIVED"],
    ARCHIVED: [],
  };
  if (program.status === status) return program;
  if (!allowed[program.status].includes(status)) {
    throw conflict(`Cannot move a ${program.status} program to ${status}`);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.enterpriseProgram.update({
      where: { id_schoolId: { id, schoolId } },
      data: { status },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "ENTERPRISE_PROGRAM",
      entityId: id,
      metadata: { event: "STATUS_CHANGED", previousStatus: program.status, status },
    });
    return updated;
  });
}

export async function listTeachers(schoolId: string) {
  return prisma.user.findMany({
    where: { schoolId, role: "TEACHER", status: "ACTIVE" },
    select: { id: true, name: true, username: true },
    orderBy: { name: "asc" },
  });
}

export async function listAssignments(schoolId: string, programId: string) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true },
  });
  if (!program) throw notFound("Program not found");
  return prisma.teacherProgramAssignment.findMany({
    where: { schoolId, programId },
    include: {
      teacher: { select: { id: true, name: true, username: true, role: true, status: true } },
      assignedBy: { select: { id: true, name: true, username: true } },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function assignTeacher(
  schoolId: string,
  actorId: string,
  programId: string,
  teacherId: string,
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true, status: true },
  });
  if (!program) throw notFound("Program not found");
  if (program.status === "ARCHIVED") throw conflict("Archived programs cannot be changed");

  const teacher = await prisma.user.findUnique({
    where: { id_schoolId: { id: teacherId, schoolId } },
    select: { id: true, role: true, status: true },
  });
  if (!teacher) throw notFound("Teacher not found");
  if (teacher.role !== "TEACHER") throw badRequest("Only teachers can be assigned to programs");
  if (teacher.status !== "ACTIVE") throw conflict("This teacher is not active");

  const existing = await prisma.teacherProgramAssignment.findUnique({
    where: { programId_teacherId: { programId, teacherId } },
    select: { id: true },
  });
  if (existing) throw conflict("Teacher is already assigned to this program");

  return prisma.$transaction(async (tx) => {
    const assignment = await tx.teacherProgramAssignment.create({
      data: { schoolId, programId, teacherId, assignedById: actorId },
      include: { teacher: { select: { id: true, name: true, username: true } } },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "TEACHER_PROGRAM_ASSIGNMENT",
      entityId: assignment.id,
      metadata: { programId, teacherId },
    });
    return assignment;
  });
}

export async function unassignTeacher(
  schoolId: string,
  actorId: string,
  programId: string,
  teacherId: string,
) {
  const assignment = await prisma.teacherProgramAssignment.findUnique({
    where: { programId_teacherId: { programId, teacherId } },
    select: { id: true },
  });
  if (!assignment) throw notFound("Assignment not found");

  return prisma.$transaction(async (tx) => {
    await tx.teacherProgramAssignment.delete({
      where: { id_schoolId: { id: assignment.id, schoolId } },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "DELETE",
      entityType: "TEACHER_PROGRAM_ASSIGNMENT",
      entityId: assignment.id,
      metadata: { programId, teacherId },
    });
    return { id: assignment.id, programId, teacherId };
  });
}

export async function listStudents(schoolId: string) {
  return prisma.user.findMany({
    where: { schoolId, role: "STUDENT", status: "ACTIVE" },
    select: { id: true, name: true, username: true },
    orderBy: { name: "asc" },
  });
}

export async function listEnrollments(schoolId: string, programId: string) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true },
  });
  if (!program) throw notFound("Program not found");
  return prisma.programEnrollment.findMany({
    where: { schoolId, programId },
    include: {
      student: { select: { id: true, name: true, username: true, role: true } },
      enrolledBy: { select: { id: true, name: true, username: true } },
      withdrawnBy: { select: { id: true, name: true, username: true } },
    },
    orderBy: { enrolledAt: "desc" },
  });
}

export async function enrollStudent(
  schoolId: string,
  actorId: string,
  programId: string,
  studentId: string,
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true, status: true },
  });
  if (!program) throw notFound("Program not found");
  if (program.status !== "ACTIVE") {
    throw conflict("Only active programs accept enrollments");
  }

  const student = await prisma.user.findUnique({
    where: { id_schoolId: { id: studentId, schoolId } },
    select: { id: true, role: true, status: true },
  });
  if (!student) throw notFound("Student not found");
  if (student.role !== "STUDENT") throw badRequest("Only students can be enrolled");
  if (student.status !== "ACTIVE") throw conflict("This student is not active");

  const active = await prisma.programEnrollment.findFirst({
    where: { schoolId, programId, studentId, status: "ACTIVE" },
    select: { id: true },
  });
  if (active) throw conflict("Student is already enrolled in this program");

  return prisma.$transaction(async (tx) => {
    const enrollment = await tx.programEnrollment.create({
      data: { schoolId, programId, studentId, enrolledById: actorId, status: "ACTIVE" },
      include: { student: { select: { id: true, name: true, username: true } } },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "PROGRAM_ENROLLMENT",
      entityId: enrollment.id,
      metadata: { programId, studentId, status: "ACTIVE" },
    });
    return enrollment;
  });
}

export async function withdrawEnrollment(
  schoolId: string,
  actorId: string,
  programId: string,
  enrollmentId: string,
) {
  const enrollment = await prisma.programEnrollment.findFirst({
    where: { id: enrollmentId, schoolId, programId },
    select: { id: true, status: true },
  });
  if (!enrollment) throw notFound("Enrollment not found");
  if (enrollment.status !== "ACTIVE") throw conflict("Enrollment is not active");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.programEnrollment.update({
      where: { id_schoolId: { id: enrollmentId, schoolId } },
      data: { status: "WITHDRAWN", withdrawnAt: new Date(), withdrawnById: actorId },
      include: { student: { select: { id: true, name: true, username: true } } },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "PROGRAM_ENROLLMENT",
      entityId: enrollmentId,
      metadata: { programId, event: "WITHDRAWN", status: "WITHDRAWN" },
    });
    return updated;
  });
}

export async function createProgramInvitation(
  schoolId: string,
  actorId: string,
  programId: string,
  data: { cohortId: string; teamId?: string; expiresInHours: number },
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true, status: true, academicYearId: true },
  });
  if (!program) throw notFound("Program not found");
  if (program.status !== "ACTIVE") {
    throw conflict("Only active programs accept invitations");
  }

  // Verify cohort belongs to school
  const cohort = await prisma.cohort.findUnique({
    where: { id_schoolId: { id: data.cohortId, schoolId } },
    select: { id: true, name: true },
  });
  if (!cohort) throw notFound("Cohort not found");

  // If teamId provided, verify it belongs to the same cohort + school
  if (data.teamId) {
    const team = await prisma.team.findUnique({
      where: { id_schoolId: { id: data.teamId, schoolId } },
      select: { id: true, name: true, cohortId: true },
    });
    if (!team) throw notFound("Team not found");
    if (team.cohortId !== data.cohortId) {
      throw badRequest("Team does not belong to this cohort");
    }
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + data.expiresInHours * 60 * 60 * 1000);

  return prisma.$transaction(async (tx) => {
    const invitation = await tx.programInvitation.create({
      data: {
        schoolId,
        programId,
        cohortId: data.cohortId,
        teamId: data.teamId ?? null,
        createdById: actorId,
        tokenHash: hashToken(rawToken),
        expiresAt,
      },
      select: {
        id: true,
        programId: true,
        cohortId: true,
        teamId: true,
        expiresAt: true,
        createdAt: true,
        redeemedAt: true,
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "PROGRAM_INVITATION",
      entityId: invitation.id,
      metadata: {
        programId,
        cohortId: data.cohortId,
        teamId: data.teamId ?? null,
        expiresAt,
      },
    });
    return { invitation, token: rawToken };
  });
}

export async function assertProgramAccess(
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
  const enrollment = await prisma.programEnrollment.findFirst({
    where: { schoolId, programId, studentId: userId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!enrollment) throw forbidden("You are not enrolled in this program");
  return program;
}

export async function assertStudentActiveEnrollment(
  tx: Prisma.TransactionClient,
  schoolId: string,
  programId: string,
  studentId: string,
) {
  const enrollment = await tx.programEnrollment.findFirst({
    where: { schoolId, programId, studentId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!enrollment) throw forbidden("You must be actively enrolled in this program");
  return enrollment;
}