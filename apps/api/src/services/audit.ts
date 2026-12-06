import prisma from "../lib/prisma.js";
import { notFound, forbidden } from "../lib/errors.js";
import type { AuditAction, Prisma } from "@prisma/client";

interface AuditEntry {
  schoolId: string;
  actorId?: string | null;
  action: AuditAction;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}

/**
 * Write an audit record using the caller's transaction client.
 *
 * Financial mutation services must call this inside the same Prisma
 * transaction as the mutation.  If the financial operation rolls back,
 * this audit row rolls back with it.  Do not call this with the global
 * Prisma client for success audit records of financial mutations.
 */
export async function writeAuditTx(tx: Prisma.TransactionClient, entry: AuditEntry) {
  await tx.auditLog.create({
    data: {
      schoolId: entry.schoolId,
      actorId: entry.actorId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      metadata: (entry.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}

/**
 * Return financial audit history for one business.
 *
 * Business lifecycle rows are matched by entityId.  Product, inventory,
 * sale, expense and reversal-request rows carry businessId in metadata.
 * The schoolId predicate is always applied, so a caller can never read
 * another school's audit history even if it knows a business ID.
 */
export async function getBusinessAuditLogs(
  schoolId: string,
  businessId: string,
  role: string,
  userId: string,
) {
  const business = await prisma.business.findUnique({
    where: { id_schoolId: { id: businessId, schoolId } },
    include: { team: { include: { members: { where: { userId } } } } },
  });
  if (!business) throw notFound("Business not found");
  if (role === "STUDENT" && business.team.members.length === 0) {
    throw forbidden("You do not have access to this business");
  }

  return prisma.auditLog.findMany({
    where: {
      schoolId,
      OR: [
        { entityType: "BUSINESS", entityId: businessId },
        { metadata: { path: ["businessId"], equals: businessId } },
      ],
    },
    include: {
      actor: { select: { id: true, name: true, username: true, role: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}