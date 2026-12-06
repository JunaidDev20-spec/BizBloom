import prisma from "../lib/prisma.js";
import { notFound, forbidden, conflict } from "../lib/errors.js";
import type { Prisma } from "@prisma/client";
import { writeAuditTx } from "./audit.js";
import { acquireBusinessLock } from "./business-lock.js";

async function verifyExpenseAccess(
  tx: Prisma.TransactionClient,
  schoolId: string,
  businessId: string,
  role: string,
  userId: string,
  requireApproved: boolean,
) {
  const business = await tx.business.findUnique({
    where: { id_schoolId: { id: businessId, schoolId } },
    include: { team: { include: { members: { where: { userId } } } } },
  });
  if (!business) throw notFound("Business not found");
  if (requireApproved) {
    if (business.status === "SUSPENDED") {
      throw forbidden("Business is suspended; new expenses are not allowed");
    }
    if (business.status !== "APPROVED") throw forbidden("Business must be approved to record expenses");
  }
  if (role === "STUDENT" && business.team.members.length === 0) {
    throw forbidden("You are not a member of this business's team");
  }
  return business;
}

export async function createExpenseTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  businessId: string,
  studentId: string,
  data: { title: string; description?: string; category?: string; amountPaise: number; incurredAt?: string },
) {
  await acquireBusinessLock(tx, businessId);
  await verifyExpenseAccess(tx, schoolId, businessId, "STUDENT", studentId, true);
  const expense = await tx.expense.create({
    data: {
      schoolId,
      businessId,
      createdById: studentId,
      title: data.title,
      description: data.description,
      category: (data.category ?? "OTHER") as never,
      amountPaise: data.amountPaise,
      status: "ACTIVE",
      incurredAt: data.incurredAt ? new Date(data.incurredAt) : new Date(),
    },
  });

  await writeAuditTx(tx, {
    schoolId,
    actorId: studentId,
    action: "CREATE",
    entityType: "EXPENSE",
    entityId: expense.id,
    metadata: {
      businessId,
      amountPaise: expense.amountPaise,
      category: expense.category,
    },
  });

  return expense;
}

export async function createExpense(
  schoolId: string,
  businessId: string,
  studentId: string,
  data: { title: string; description?: string; category?: string; amountPaise: number; incurredAt?: string },
) {
  return prisma.$transaction((tx) => createExpenseTx(tx, schoolId, businessId, studentId, data));
}

export async function getExpenses(schoolId: string, businessId: string, role: string, userId: string) {
  await verifyExpenseAccess(prisma as any, schoolId, businessId, role, userId, false);
  return prisma.expense.findMany({
    where: { schoolId, businessId, reversalOfId: null },
    include: { createdBy: { select: { name: true, username: true } }, reversedBy: { select: { id: true, createdAt: true, createdById: true } } },
    orderBy: { incurredAt: "desc" },
  });
}

export async function getExpense(schoolId: string, expenseId: string, role: string, userId: string) {
  const expense = await prisma.expense.findFirst({
    where: { id: expenseId, schoolId },
    include: { business: { include: { team: { include: { members: { where: { userId } } } } } }, createdBy: { select: { name: true, username: true } } },
  });
  if (!expense) throw notFound("Expense not found");
  if (role === "STUDENT" && expense.business.team.members.length === 0) throw forbidden("You do not have access to this expense");
  return expense;
}

export interface ReverseExpenseOptions {
  allowSuspended?: boolean;
  actorRole?: string;
  reversalRequestId?: string;
}

export async function reverseExpenseTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  expenseId: string,
  userId: string,
  note?: string,
  options: ReverseExpenseOptions = {},
) {
  const initial = await tx.expense.findFirst({
    where: { id: expenseId, schoolId, reversalOfId: null },
    select: { businessId: true },
  });
  if (!initial) throw notFound("Expense not found or already reversed");
  await acquireBusinessLock(tx, initial.businessId);

  const original = await tx.expense.findFirst({
    where: { id: expenseId, schoolId, reversalOfId: null },
    include: { business: { include: { team: { include: { members: { where: { userId } } } } } } },
  });
  if (!original) throw notFound("Expense not found or already reversed");

  if (original.business.status === "SUSPENDED" && !options.allowSuspended) {
    throw forbidden("Business is suspended; a teacher-approved reversal request is required");
  }
  if (original.business.status !== "APPROVED" && !options.allowSuspended) {
    throw forbidden("Business must be approved to reverse expenses");
  }
  if (!options.allowSuspended) {
    if (options.actorRole && options.actorRole !== "STUDENT") {
      throw forbidden("Only team members may reverse expenses");
    }
    if (original.business.team.members.length === 0) {
      throw forbidden("You do not have access to reverse this expense");
    }
  }

  const claimed = await tx.expense.updateMany({
    where: { id: expenseId, schoolId, status: "ACTIVE", reversalOfId: null },
    data: { status: "REVERSED" },
  });
  if (claimed.count === 0) throw conflict("Expense has already been reversed");

  const reversal = await tx.expense.create({
    data: {
      schoolId,
      businessId: original.businessId,
      createdById: userId,
      title: `REVERSAL: ${original.title}`,
      description: note ?? `Reversal of expense ${original.id}`,
      category: original.category,
      amountPaise: original.amountPaise,
      status: "REVERSED",
      incurredAt: new Date(),
      reversalOfId: original.id,
    },
  });

  await writeAuditTx(tx, {
    schoolId,
    actorId: userId,
    action: "REVERSE",
    entityType: "EXPENSE",
    entityId: original.id,
    metadata: {
      businessId: original.businessId,
      originalExpenseId: original.id,
      reversalExpenseId: reversal.id,
      reversalType: "EXPENSE",
      amountPaise: original.amountPaise,
      reversalRequestId: options.reversalRequestId ?? null,
    },
  });

  return { original: { ...original, status: "REVERSED" as const }, reversal };
}

export async function reverseExpense(
  schoolId: string,
  expenseId: string,
  userId: string,
  note?: string,
  role = "STUDENT",
  options: Omit<ReverseExpenseOptions, "actorRole"> = {},
) {
  return prisma.$transaction((tx) =>
    reverseExpenseTx(tx, schoolId, expenseId, userId, note, { ...options, actorRole: role }),
  );
}
