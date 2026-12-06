import prisma from "../lib/prisma.js";
import { notFound, forbidden, conflict } from "../lib/errors.js";
import { reverseSaleTx } from "./sale.js";
import { reverseExpenseTx } from "./expense.js";
import { writeAuditTx } from "./audit.js";
import type { Prisma, ReversalRequestStatus } from "@prisma/client";

const REQUEST_STATUSES: ReversalRequestStatus[] = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "EXECUTED",
];

export function parseRequestStatus(value: string | undefined): ReversalRequestStatus | undefined {
  if (!value) return undefined;
  const upper = value.toUpperCase();
  if (!REQUEST_STATUSES.includes(upper as ReversalRequestStatus)) return undefined;
  return upper as ReversalRequestStatus;
}

const requestInclude = {
  business: {
    select: {
      id: true,
      name: true,
      status: true,
      team: { select: { id: true, name: true } },
    },
  },
  requestedBy: { select: { id: true, name: true, username: true } },
  reviewedBy: { select: { id: true, name: true, username: true } },
  sale: {
    include: {
      items: {
        include: { product: { select: { name: true, unit: true } } },
      },
    },
  },
  expense: true,
  reversalExpense: {
    select: {
      id: true,
      title: true,
      amountPaise: true,
      status: true,
      incurredAt: true,
    },
  },
} satisfies Prisma.ReversalRequestInclude;

async function verifyTeacher(
  tx: Prisma.TransactionClient,
  schoolId: string,
  teacherId: string,
) {
  const teacher = await tx.user.findFirst({
    where: { id: teacherId, schoolId, role: "TEACHER", status: "ACTIVE" },
    select: { id: true },
  });
  if (!teacher) throw forbidden("Only authorized teachers may review reversal requests");
}

function mapUniqueConflict(error: unknown): never {
  const err = error as { code?: string };
  if (err.code === "P2002") {
    throw conflict("An active reversal request already exists for this transaction");
  }
  throw error;
}

async function assertNoActiveRequest(
  tx: Prisma.TransactionClient,
  schoolId: string,
  original: { saleId?: string; expenseId?: string },
) {
  const active = await tx.reversalRequest.findFirst({
    where: {
      schoolId,
      ...(original.saleId ? { saleId: original.saleId } : {}),
      ...(original.expenseId ? { expenseId: original.expenseId } : {}),
      status: { in: ["PENDING", "APPROVED"] },
    },
    select: { id: true },
  });
  if (active) {
    throw conflict("An active reversal request already exists for this transaction");
  }
}

export async function createSaleReversalRequestTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  saleId: string,
  studentId: string,
  reason: string,
) {
  const sale = await tx.sale.findFirst({
    where: { id: saleId, schoolId },
    include: {
      business: {
        include: { team: { include: { members: { where: { userId: studentId } } } } },
      },
    },
  });
  if (!sale) throw notFound("Sale not found");
  if (sale.status !== "COMPLETED") throw conflict("Sale has already been reversed");
  if (sale.business.status !== "SUSPENDED") {
    throw conflict("Reversal requests are only available for suspended businesses");
  }
  if (sale.business.team.members.length === 0) {
    throw forbidden("You are not a member of this business's team");
  }

  await assertNoActiveRequest(tx, schoolId, { saleId: sale.id });

  try {
    const request = await tx.reversalRequest.create({
      data: {
        schoolId,
        businessId: sale.businessId,
        saleId: sale.id,
        requestedById: studentId,
        reason,
        status: "PENDING",
      },
    });

    await writeAuditTx(tx, {
      schoolId,
      actorId: studentId,
      action: "CREATE",
      entityType: "REVERSAL_REQUEST",
      entityId: request.id,
      metadata: {
        businessId: sale.businessId,
        originalType: "SALE",
        originalId: sale.id,
        status: "PENDING",
        reason,
      },
    });

    return request;
  } catch (error) {
    mapUniqueConflict(error);
  }
}

export async function createSaleReversalRequest(
  schoolId: string,
  saleId: string,
  studentId: string,
  reason: string,
) {
  return prisma.$transaction((tx) =>
    createSaleReversalRequestTx(tx, schoolId, saleId, studentId, reason),
  );
}

export async function createExpenseReversalRequestTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  expenseId: string,
  studentId: string,
  reason: string,
) {
  const expense = await tx.expense.findFirst({
    where: { id: expenseId, schoolId, reversalOfId: null },
    include: {
      business: {
        include: { team: { include: { members: { where: { userId: studentId } } } } },
      },
    },
  });
  if (!expense) throw notFound("Expense not found or already reversed");
  if (expense.status !== "ACTIVE") throw conflict("Expense has already been reversed");
  if (expense.business.status !== "SUSPENDED") {
    throw conflict("Reversal requests are only available for suspended businesses");
  }
  if (expense.business.team.members.length === 0) {
    throw forbidden("You are not a member of this business's team");
  }

  await assertNoActiveRequest(tx, schoolId, { expenseId: expense.id });

  try {
    const request = await tx.reversalRequest.create({
      data: {
        schoolId,
        businessId: expense.businessId,
        expenseId: expense.id,
        requestedById: studentId,
        reason,
        status: "PENDING",
      },
    });

    await writeAuditTx(tx, {
      schoolId,
      actorId: studentId,
      action: "CREATE",
      entityType: "REVERSAL_REQUEST",
      entityId: request.id,
      metadata: {
        businessId: expense.businessId,
        originalType: "EXPENSE",
        originalId: expense.id,
        status: "PENDING",
        reason,
      },
    });

    return request;
  } catch (error) {
    mapUniqueConflict(error);
  }
}

export async function createExpenseReversalRequest(
  schoolId: string,
  expenseId: string,
  studentId: string,
  reason: string,
) {
  return prisma.$transaction((tx) =>
    createExpenseReversalRequestTx(tx, schoolId, expenseId, studentId, reason),
  );
}

export async function listReversalRequests(
  schoolId: string,
  role: string,
  userId: string,
  status?: ReversalRequestStatus,
) {
  return prisma.reversalRequest.findMany({
    where: {
      schoolId,
      ...(role === "STUDENT" ? { requestedById: userId } : {}),
      ...(status ? { status } : {}),
    },
    include: requestInclude,
    orderBy: { requestedAt: "desc" },
    take: 200,
  });
}

export async function getReversalRequest(
  schoolId: string,
  requestId: string,
  role: string,
  userId: string,
) {
  const request = await prisma.reversalRequest.findFirst({
    where: { id: requestId, schoolId },
    include: requestInclude,
  });
  if (!request) throw notFound("Reversal request not found");
  if (role === "STUDENT" && request.requestedById !== userId) {
    throw notFound("Reversal request not found");
  }
  return request;
}

export async function approveReversalRequestTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  requestId: string,
  teacherId: string,
) {
  await verifyTeacher(tx, schoolId, teacherId);

    const request = await tx.reversalRequest.findFirst({
      where: { id: requestId, schoolId },
      include: { sale: { include: { items: true } }, expense: true },
    });
    if (!request) throw notFound("Reversal request not found");

    const now = new Date();
    const claimed = await tx.reversalRequest.updateMany({
      where: { id: requestId, schoolId, status: "PENDING" },
      data: {
        status: "APPROVED",
        reviewedById: teacherId,
        decidedAt: now,
      },
    });
    if (claimed.count === 0) {
      throw conflict("Reversal request is not pending");
    }

    let reversalExpenseId: string | null = null;

    if (request.saleId) {
      if (!request.sale) throw notFound("Original sale not found");
      await reverseSaleTx(tx, schoolId, request.saleId, teacherId, request.reason, {
        allowSuspended: true,
        actorRole: "TEACHER",
        reversalRequestId: request.id,
      });
    } else if (request.expenseId) {
      if (!request.expense) throw notFound("Original expense not found");
      const result = await reverseExpenseTx(tx, schoolId, request.expenseId, teacherId, request.reason, {
        allowSuspended: true,
        actorRole: "TEACHER",
        reversalRequestId: request.id,
      });
      reversalExpenseId = result.reversal.id;
    } else {
      throw conflict("Reversal request has no original transaction");
    }

    await tx.reversalRequest.update({
      where: { id: request.id },
      data: {
        status: "EXECUTED",
        executedAt: new Date(),
        reversalExpenseId,
      },
    });

    await writeAuditTx(tx, {
      schoolId,
      actorId: teacherId,
      action: "APPROVE",
      entityType: "REVERSAL_REQUEST",
      entityId: request.id,
      metadata: {
        businessId: request.businessId,
        originalType: request.saleId ? "SALE" : "EXPENSE",
        originalId: request.saleId ?? request.expenseId,
        status: "APPROVED",
      },
    });

    await writeAuditTx(tx, {
      schoolId,
      actorId: teacherId,
      action: "REVERSE",
      entityType: "REVERSAL_REQUEST",
      entityId: request.id,
      metadata: {
        businessId: request.businessId,
        originalType: request.saleId ? "SALE" : "EXPENSE",
        originalId: request.saleId ?? request.expenseId,
        status: "EXECUTED",
        requestedById: request.requestedById,
        reversalExpenseId,
      },
    });

    return tx.reversalRequest.findUniqueOrThrow({
      where: { id: request.id },
      include: requestInclude,
    });
}

export async function approveReversalRequest(
  schoolId: string,
  requestId: string,
  teacherId: string,
) {
  return prisma.$transaction((tx) =>
    approveReversalRequestTx(tx, schoolId, requestId, teacherId),
  );
}

export async function rejectReversalRequestTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  requestId: string,
  teacherId: string,
  reason: string,
) {
  await verifyTeacher(tx, schoolId, teacherId);

    const request = await tx.reversalRequest.findFirst({
      where: { id: requestId, schoolId },
      select: { id: true, businessId: true, status: true },
    });
    if (!request) throw notFound("Reversal request not found");

    const claimed = await tx.reversalRequest.updateMany({
      where: { id: requestId, schoolId, status: "PENDING" },
      data: {
        status: "REJECTED",
        reviewedById: teacherId,
        decidedAt: new Date(),
        rejectionReason: reason,
      },
    });
    if (claimed.count === 0) {
      throw conflict("Reversal request is not pending");
    }

    await writeAuditTx(tx, {
      schoolId,
      actorId: teacherId,
      action: "REJECT",
      entityType: "REVERSAL_REQUEST",
      entityId: request.id,
      metadata: {
        businessId: request.businessId,
        status: "REJECTED",
        rejectionReason: reason,
      },
    });

    return tx.reversalRequest.findUniqueOrThrow({
      where: { id: request.id },
      include: requestInclude,
    });
}

export async function rejectReversalRequest(
  schoolId: string,
  requestId: string,
  teacherId: string,
  reason: string,
) {
  return prisma.$transaction((tx) =>
    rejectReversalRequestTx(tx, schoolId, requestId, teacherId, reason),
  );
}