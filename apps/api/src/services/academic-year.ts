import prisma from "../lib/prisma.js";
import { notFound, conflict, badRequest } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";
import type { Prisma } from "@prisma/client";

function assertDateOrder(startDate: Date, endDate: Date) {
  if (endDate < startDate) {
    throw badRequest("End date must be on or after start date");
  }
}

async function assertNoOverlap(
  tx: Prisma.TransactionClient,
  schoolId: string,
  startDate: Date,
  endDate: Date,
  excludeId?: string,
) {
  // Serialize per-school academic year writes so concurrent create/update
  // requests cannot both pass the overlap check.  pg_advisory_xact_lock is
  // released automatically when the transaction commits or rolls back.
  await tx.$executeRawUnsafe(
    `SELECT pg_advisory_xact_lock(('x'||substring(replace($1::text,'-','') from 1 for 16))::bit(64)::bigint)`,
    schoolId,
  );

  const overlap = await tx.academicYear.findFirst({
    where: {
      schoolId,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      startDate: { lt: endDate },
      endDate: { gt: startDate },
    },
    select: { id: true, name: true, startDate: true, endDate: true },
  });
  if (overlap) {
    throw conflict(`Academic year dates overlap with ${overlap.name}`);
  }
}

export async function createAcademicYear(
  schoolId: string,
  actorId: string,
  data: { name: string; startDate: string; endDate: string },
) {
  const startDate = new Date(data.startDate);
  const endDate = new Date(data.endDate);
  assertDateOrder(startDate, endDate);

  const existing = await prisma.academicYear.findUnique({
    where: { schoolId_name: { schoolId, name: data.name } },
    select: { id: true },
  });
  if (existing) throw conflict("An academic year with this name already exists");

  return prisma.$transaction(async (tx) => {
    await assertNoOverlap(tx, schoolId, startDate, endDate);
    const year = await tx.academicYear.create({
      data: { schoolId, name: data.name, startDate, endDate, status: "UPCOMING" },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "ACADEMIC_YEAR",
      entityId: year.id,
      metadata: { name: year.name, startDate, endDate, status: year.status },
    });
    return year;
  });
}

export async function getAcademicYears(schoolId: string) {
  return prisma.academicYear.findMany({
    where: { schoolId },
    orderBy: { startDate: "desc" },
    include: { _count: { select: { programs: true, businesses: true } } },
  });
}

export async function getAcademicYear(schoolId: string, id: string) {
  const year = await prisma.academicYear.findUnique({
    where: { id_schoolId: { id, schoolId } },
    include: {
      _count: { select: { programs: true, businesses: true } },
      programs: {
        orderBy: { name: "asc" },
        select: { id: true, name: true, status: true, startDate: true, endDate: true },
      },
    },
  });
  if (!year) throw notFound("Academic year not found");
  return year;
}

export async function updateAcademicYear(
  schoolId: string,
  actorId: string,
  id: string,
  data: {
    name?: string;
    startDate?: string;
    endDate?: string;
    status?: "UPCOMING" | "ACTIVE" | "COMPLETED";
  },
) {
  const year = await prisma.academicYear.findUnique({
    where: { id_schoolId: { id, schoolId } },
  });
  if (!year) throw notFound("Academic year not found");

  const startDate = data.startDate ? new Date(data.startDate) : year.startDate;
  const endDate = data.endDate ? new Date(data.endDate) : year.endDate;
  assertDateOrder(startDate, endDate);

  if (data.name) {
    const duplicate = await prisma.academicYear.findFirst({
      where: { schoolId, name: data.name, id: { not: id } },
      select: { id: true },
    });
    if (duplicate) throw conflict("An academic year with this name already exists");
  }

  return prisma.$transaction(async (tx) => {
    let status = data.status ?? year.status;
    await assertNoOverlap(tx, schoolId, startDate, endDate, id);

    // Ensure changing the year's dates does not exclude existing associated programs.
    const programs = await tx.enterpriseProgram.findMany({
      where: { schoolId, academicYearId: id },
      select: { id: true, name: true, startDate: true, endDate: true },
    });
    const excluded = programs.find(
      (p) => p.startDate < startDate || p.endDate > endDate,
    );
    if (excluded) {
      throw conflict(
        `Cannot shrink academic year: program "${excluded.name}" falls outside the new date range`,
      );
    }

    if (status === "ACTIVE" && year.status !== "ACTIVE") {
      await tx.academicYear.updateMany({
        where: { schoolId, status: "ACTIVE", id: { not: id } },
        data: { status: "COMPLETED" },
      });
    }
    if (year.status === "ACTIVE" && status !== "ACTIVE") {
      throw conflict("Use the activate endpoint to change the active academic year");
    }
    if (year.status === "COMPLETED" && status === "UPCOMING") {
      throw conflict("A completed academic year cannot be moved back to upcoming");
    }

    const updated = await tx.academicYear.update({
      where: { id_schoolId: { id, schoolId } },
      data: {
        name: data.name ?? year.name,
        startDate,
        endDate,
        status,
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "ACADEMIC_YEAR",
      entityId: id,
      metadata: { previous: { status: year.status }, next: { status } },
    });
    return updated;
  });
}

export async function activateAcademicYear(schoolId: string, actorId: string, id: string) {
  const year = await prisma.academicYear.findUnique({
    where: { id_schoolId: { id, schoolId } },
  });
  if (!year) throw notFound("Academic year not found");
  if (year.status === "COMPLETED") {
    throw conflict("A completed academic year cannot be activated");
  }
  if (year.status === "ACTIVE") return year;

  return prisma.$transaction(async (tx) => {
    await tx.academicYear.updateMany({
      where: { schoolId, status: "ACTIVE", id: { not: id } },
      data: { status: "COMPLETED" },
    });
    const updated = await tx.academicYear.update({
      where: { id_schoolId: { id, schoolId } },
      data: { status: "ACTIVE" },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "ACADEMIC_YEAR",
      entityId: id,
      metadata: { event: "ACTIVATED", status: "ACTIVE" },
    });
    return updated;
  });
}

export async function requireAcademicYear(
  tx: Prisma.TransactionClient,
  schoolId: string,
  id: string,
) {
  const year = await tx.academicYear.findUnique({
    where: { id_schoolId: { id, schoolId } },
  });
  if (!year) throw notFound("Academic year not found");
  return year;
}