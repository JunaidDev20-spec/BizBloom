import prisma from "../lib/prisma.js";
import { notFound, forbidden, conflict, badRequest } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";
import { acquireBusinessLock } from "./business-lock.js";
import type { Prisma } from "@prisma/client";

/**
 * Program ids a teacher is assigned to.  Empty for unassigned teachers.
 */
export async function getTeacherAssignedProgramIds(
  schoolId: string,
  teacherId: string,
): Promise<string[]> {
  const assignments = await prisma.teacherProgramAssignment.findMany({
    where: { schoolId, teacherId },
    select: { programId: true },
  });
  return assignments.map((a) => a.programId);
}

/**
 * Verify a teacher may act on a business.  Admins are school-wide and skip
 * this check.  Teachers with no program assignments retain school-wide access
 * (backward compatibility).  Teachers with assigned programs are scoped to
 * businesses tied to those programs (directly via enterpriseProgramId, or via
 * a team member who is actively enrolled in an assigned program).
 */
export async function assertTeacherBusinessScope(
  schoolId: string,
  role: string,
  teacherId: string,
  businessId: string,
): Promise<void> {
  if (role === "ADMIN") return;
  const programIds = await getTeacherAssignedProgramIds(schoolId, teacherId);
  // Teachers without any program assignment retain school-wide access to
  // preserve existing workflows.  Scoping applies only when assignments exist.
  if (programIds.length === 0) return;
  const business = await prisma.business.findFirst({
    where: {
      id_schoolId: { id: businessId, schoolId },
      OR: [
        { enterpriseProgramId: { in: programIds } },
        {
          team: {
            members: {
              some: {
                user: {
                  programEnrollments: {
                    some: {
                      schoolId,
                      programId: { in: programIds },
                      status: "ACTIVE",
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
    select: { id: true },
  });
  if (!business) {
    throw forbidden("You do not have access to this business");
  }
}

/**
 * Create a business for a team.  Only students who are members of
 * the team can do this.  One business per team (enforced by DB unique
 * constraint on Business.teamId).
 */
export async function createBusiness(
  schoolId: string,
  studentId: string,
  data: { teamId: string; name: string; description?: string; businessPlanId?: string },
) {
  // Verify the team belongs to the school and the student is a member
  const team = await prisma.team.findUnique({
    where: { id_schoolId: { id: data.teamId, schoolId } },
    include: { members: { where: { userId: studentId } } },
  });
  if (!team) throw notFound("Team not found");
  if (team.members.length === 0) throw forbidden("You are not a member of this team");

  // Check if the team already has a business (DB also enforces this)
  const existing = await prisma.business.findUnique({
    where: { teamId: data.teamId },
  });
  if (existing) throw conflict("This team already has a business");

  return prisma.$transaction(async (tx) => {
    let plan:
      | {
          id: string;
          status: string;
          reviewedById: string | null;
          programId: string;
          academicYearId: string;
        }
      | null = null;

    if (data.businessPlanId) {
      const selected = await tx.businessPlan.findFirst({
        where: {
          id: data.businessPlanId,
          schoolId,
          studentId,
          status: "APPROVED",
        },
        select: {
          id: true,
          status: true,
          reviewedById: true,
          programId: true,
          program: { select: { academicYearId: true } },
        },
      });
      if (!selected) throw conflict("An approved business plan is required for this student");
      plan = {
        id: selected.id,
        status: selected.status,
        reviewedById: selected.reviewedById,
        programId: selected.programId,
        academicYearId: selected.program.academicYearId,
      };
      const enrollment = await tx.programEnrollment.findFirst({
        where: { schoolId, programId: plan.programId, studentId, status: "ACTIVE" },
        select: { id: true },
      });
      if (!enrollment) throw forbidden("You must be actively enrolled in the plan's program");
    }

    const business = await tx.business.create({
      data: {
        schoolId,
        teamId: data.teamId,
        name: data.name,
        description: data.description,
        status: plan ? "APPROVED" : "PENDING",
        academicYearId: plan?.academicYearId ?? null,
        enterpriseProgramId: plan?.programId ?? null,
      },
      include: {
        team: { select: { name: true, cohort: { select: { name: true } } } },
      },
    });

    if (plan) {
      // Atomically link the plan to the new business only if it has not been
      // linked before.  This conditional update is the concurrency guard: two
      // simultaneous registrations using the same plan cannot both succeed,
      // because only one will match businessId IS NULL.  The rollback of the
      // losing transaction also undoes its business creation.
      const claimed = await tx.businessPlan.updateMany({
        where: {
          id: plan.id,
          schoolId,
          businessId: null,
        },
        data: { businessId: business.id },
      });
      if (claimed.count === 0) {
        throw conflict("This approved plan has already been used to register a business");
      }
      await tx.businessStatusEvent.create({
        data: {
          schoolId,
          businessId: business.id,
          event: "APPROVED",
          note: "Approved through the business plan review",
          createdById: plan.reviewedById ?? studentId,
        },
      });
    } else {
      await tx.businessStatusEvent.create({
        data: {
          schoolId,
          businessId: business.id,
          event: "SUBMITTED",
          createdById: studentId,
        },
      });
    }

    await writeAuditTx(tx, {
      schoolId,
      actorId: studentId,
      action: "CREATE",
      entityType: "BUSINESS",
      entityId: business.id,
      metadata: {
        event: plan ? "APPROVED_VIA_PLAN" : "SUBMITTED",
        businessId: business.id,
        teamId: data.teamId,
        businessPlanId: plan?.id ?? null,
        status: business.status,
      },
    });

    return business;
  });
}

/**
 * List businesses.  Admins see all in their school.  Teachers see only
 * businesses tied to their assigned programs (directly, or via a team member
 * actively enrolled in an assigned program).  Students see only businesses
 * for teams they belong to.
 */
export async function getBusinesses(schoolId: string, role: string, userId: string) {
  if (role === "ADMIN") {
    return prisma.business.findMany({
      where: { schoolId },
      include: {
        team: { select: { name: true, cohort: { select: { name: true } } } },
        statusEvents: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  if (role === "TEACHER") {
    const programIds = await getTeacherAssignedProgramIds(schoolId, userId);
    // Teachers without program assignments see all school businesses
    // (backward compatibility).  Scoping applies only when assignments exist.
    if (programIds.length === 0) {
      return prisma.business.findMany({
        where: { schoolId },
        include: {
          team: { select: { name: true, cohort: { select: { name: true } } } },
          statusEvents: { orderBy: { createdAt: "desc" }, take: 1 },
        },
        orderBy: { createdAt: "desc" },
      });
    }
    return prisma.business.findMany({
      where: {
        schoolId,
        OR: [
          { enterpriseProgramId: { in: programIds } },
          {
            team: {
              members: {
                some: {
                  user: {
                    programEnrollments: {
                      some: {
                        schoolId,
                        programId: { in: programIds },
                        status: "ACTIVE",
                      },
                    },
                  },
                },
              },
            },
          },
        ],
      },
      include: {
        team: { select: { name: true, cohort: { select: { name: true } } } },
        statusEvents: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  // Student — only businesses for their teams
  const memberships = await prisma.teamMember.findMany({
    where: { userId, schoolId },
    select: { teamId: true },
  });
  const teamIds = memberships.map((m) => m.teamId);

  return prisma.business.findMany({
    where: { schoolId, teamId: { in: teamIds } },
    include: {
      team: { select: { name: true, cohort: { select: { name: true } } } },
      statusEvents: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Get a single business.  Teachers can view any business in their
 * school; students can only view businesses for their own teams.
 */
export async function getBusiness(schoolId: string, businessId: string, role: string, userId: string) {
  const business = await prisma.business.findUnique({
    where: { id_schoolId: { id: businessId, schoolId } },
    include: {
      team: { select: { name: true, cohort: { select: { name: true } } } },
      statusEvents: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!business) throw notFound("Business not found");

  // Teachers may only view businesses within their assigned-program scope.
  if (role === "TEACHER") {
    await assertTeacherBusinessScope(schoolId, role, userId, businessId);
  }

  // Students can only see their own team's business
  if (role === "STUDENT") {
    const membership = await prisma.teamMember.findFirst({
      where: { userId, teamId: business.teamId, schoolId },
    });
    if (!membership) throw forbidden("You do not have access to this business");
  }

  return business;
}
export async function getPendingBusinesses(
  schoolId: string,
  role: string,
  userId: string,
) {
  const where: Record<string, unknown> = { schoolId, status: "PENDING" };
  if (role === "TEACHER") {
    const programIds = await getTeacherAssignedProgramIds(schoolId, userId);
    // Teachers without program assignments see all pending school businesses
    // (backward compatibility).  Scoping applies only when assignments exist.
    if (programIds.length > 0) {
      where["OR"] = [
        { enterpriseProgramId: { in: programIds } },
        {
          team: {
            members: {
              some: {
                user: {
                  programEnrollments: {
                    some: {
                      schoolId,
                      programId: { in: programIds },
                      status: "ACTIVE",
                    },
                  },
                },
              },
            },
          },
        },
      ];
    }
  }
  return prisma.business.findMany({
    where,
    include: {
      team: {
        select: {
          name: true,
          cohort: { select: { name: true } },
          members: {
            select: { user: { select: { id: true, name: true, username: true } } },
          },
        },
      },
      statusEvents: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Teacher-only: approve a pending business.
 * Records a BusinessStatusEvent.
 */
export async function approveBusinessTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  role: string,
  businessId: string,
  teacherId: string,
  note?: string,
) {
  await assertTeacherBusinessScope(schoolId, role, teacherId, businessId);

  const claimed = await tx.business.updateMany({
    where: { id: businessId, schoolId, status: "PENDING" },
    data: { status: "APPROVED" },
  });
  if (claimed.count === 0) {
    const existing = await tx.business.findUnique({
      where: { id_schoolId: { id: businessId, schoolId } },
      select: { status: true },
    });
    if (!existing) throw notFound("Business not found");
    throw conflict("Business is not pending");
  }

  const updated = await tx.business.findUniqueOrThrow({
    where: { id_schoolId: { id: businessId, schoolId } },
    include: {
      team: { select: { name: true, cohort: { select: { name: true } } } },
    },
  });
  await tx.businessStatusEvent.create({
    data: {
      schoolId,
      businessId,
      event: "APPROVED",
      note,
      createdById: teacherId,
    },
  });
  await writeAuditTx(tx, {
    schoolId,
    actorId: teacherId,
    action: "APPROVE",
    entityType: "BUSINESS",
    entityId: businessId,
    metadata: {
      event: "APPROVED",
      businessId,
      note: note ?? null,
      status: "APPROVED",
    },
  });
  return updated;
}

export async function approveBusiness(
  schoolId: string,
  role: string,
  businessId: string,
  teacherId: string,
  note?: string,
) {
  return prisma.$transaction((tx) => approveBusinessTx(tx, schoolId, role, businessId, teacherId, note));
}

/**
 * Teacher-only: reject a pending business.
 * Records a BusinessStatusEvent.
 */
export async function rejectBusinessTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  role: string,
  businessId: string,
  teacherId: string,
  note?: string,
) {
  await assertTeacherBusinessScope(schoolId, role, teacherId, businessId);

  const claimed = await tx.business.updateMany({
    where: { id: businessId, schoolId, status: "PENDING" },
    data: { status: "REJECTED" },
  });
  if (claimed.count === 0) {
    const existing = await tx.business.findUnique({
      where: { id_schoolId: { id: businessId, schoolId } },
      select: { status: true },
    });
    if (!existing) throw notFound("Business not found");
    throw conflict("Business is not pending");
  }

  const updated = await tx.business.findUniqueOrThrow({
    where: { id_schoolId: { id: businessId, schoolId } },
    include: {
      team: { select: { name: true, cohort: { select: { name: true } } } },
    },
  });
  await tx.businessStatusEvent.create({
    data: {
      schoolId,
      businessId,
      event: "REJECTED",
      note,
      createdById: teacherId,
    },
  });
  await writeAuditTx(tx, {
    schoolId,
    actorId: teacherId,
    action: "REJECT",
    entityType: "BUSINESS",
    entityId: businessId,
    metadata: {
      event: "REJECTED",
      businessId,
      note: note ?? null,
      status: "REJECTED",
    },
  });
  return updated;
}

export async function rejectBusiness(
  schoolId: string,
  role: string,
  businessId: string,
  teacherId: string,
  note?: string,
) {
  return prisma.$transaction((tx) => rejectBusinessTx(tx, schoolId, role, businessId, teacherId, note));
}

/**
 * Teacher-only: suspend an approved business.
 *
 * The status update, BusinessStatusEvent and AuditLog are committed in one
 * transaction.  The caller must hold the business advisory lock (the public
 * wrapper below does this) so financial mutations cannot slip through
 * between the status check and commit.
 */
export async function suspendBusinessTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  role: string,
  businessId: string,
  teacherId: string,
  reason: string,
) {
  if (!reason.trim()) throw badRequest("A suspension reason is required");

  const teacher = await tx.user.findFirst({
    where: { id: teacherId, schoolId, role: { in: ["TEACHER", "ADMIN"] }, status: "ACTIVE" },
    select: { id: true },
  });
  if (!teacher) throw forbidden("Only authorized teachers or administrators may suspend businesses");

  await assertTeacherBusinessScope(schoolId, role, teacherId, businessId);

  const business = await tx.business.findUnique({
    where: { id_schoolId: { id: businessId, schoolId } },
  });
  if (!business) throw notFound("Business not found");
  if (business.status !== "APPROVED") {
    throw conflict("Only approved businesses can be suspended");
  }

  const claimed = await tx.business.updateMany({
    where: { id: businessId, schoolId, status: "APPROVED" },
    data: { status: "SUSPENDED" },
  });
  if (claimed.count === 0) throw conflict("Business status changed before suspension");

  await tx.businessStatusEvent.create({
    data: {
      schoolId,
      businessId,
      event: "SUSPENDED",
      note: reason,
      createdById: teacherId,
    },
  });

  const suspendedAt = new Date();
  await writeAuditTx(tx, {
    schoolId,
    actorId: teacherId,
    action: "SUSPEND",
    entityType: "BUSINESS",
    entityId: businessId,
    metadata: {
      event: "SUSPENDED",
      businessId,
      previousStatus: "APPROVED",
      newStatus: "SUSPENDED",
      reason,
      suspendedAt,
    },
  });

  return tx.business.findUniqueOrThrow({
    where: { id: businessId },
    include: {
      team: { select: { name: true, cohort: { select: { name: true } } } },
    },
  });
}

export async function suspendBusiness(
  schoolId: string,
  role: string,
  businessId: string,
  teacherId: string,
  reason: string,
) {
  return prisma.$transaction(async (tx) => {
    await acquireBusinessLock(tx, businessId);
    return suspendBusinessTx(tx, schoolId, role, businessId, teacherId, reason);
  });
}
