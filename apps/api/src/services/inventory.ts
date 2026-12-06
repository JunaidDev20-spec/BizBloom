import prisma from "../lib/prisma.js";
import { notFound, forbidden, badRequest } from "../lib/errors.js";
import type { Prisma } from "@prisma/client";
import { writeAuditTx } from "./audit.js";
import { acquireBusinessLock } from "./business-lock.js";

const MAX_INT32 = 2_147_483_647;

async function verifyProductAccess(
  tx: Prisma.TransactionClient,
  schoolId: string,
  productId: string,
  role: string,
  userId: string,
  requireApproved: boolean,
) {
  const product = await tx.product.findFirst({
    where: { id: productId, schoolId },
    include: { business: { include: { team: { include: { members: { where: { userId } } } } } } },
  });
  if (!product) throw notFound("Product not found");
  if (requireApproved) {
    if (product.business.status === "SUSPENDED") {
      throw forbidden("Business is suspended; stock-in operations are not allowed");
    }
    if (product.business.status !== "APPROVED") {
      throw forbidden("Business must be approved before stock-in");
    }
  }
  if (role === "STUDENT") {
    if (product.business.team.members.length === 0) throw forbidden("You are not a member of this business's team");
  }
  return product;
}

export async function stockInTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  productId: string,
  studentId: string,
  data: { quantity: number; unitCostPaise: number; note?: string },
) {
  const initial = await tx.product.findFirst({
    where: { id: productId, schoolId },
    select: { businessId: true },
  });
  if (!initial) throw notFound("Product not found");
  await acquireBusinessLock(tx, initial.businessId);

  const product = await verifyProductAccess(tx, schoolId, productId, "STUDENT", studentId, true);
  const businessId = product.businessId;

  const rows = await tx.$queryRaw<
    Array<{ id: string; quantityOnHand: number; inventoryValuePaise: number; averageUnitCostPaise: number }>
  >`
    SELECT "id", "quantityOnHand", "inventoryValuePaise", "averageUnitCostPaise"
    FROM "InventoryBalance"
    WHERE "productId" = ${productId}::uuid
      AND "businessId" = ${businessId}::uuid
      AND "schoolId" = ${schoolId}::uuid
    FOR UPDATE
  `;

  let currentQty = 0;
  let currentVal = 0;
  let balanceId: string;

  if (rows.length > 0) {
    const row = rows[0]!;
    currentQty = row.quantityOnHand;
    currentVal = row.inventoryValuePaise;
    balanceId = row.id;
  } else {
    await tx.$executeRaw`
      INSERT INTO "InventoryBalance" ("id","schoolId","businessId","productId","quantityOnHand","inventoryValuePaise","averageUnitCostPaise","createdAt","updatedAt")
      VALUES (gen_random_uuid(), ${schoolId}::uuid, ${businessId}::uuid, ${productId}::uuid, 0, 0, 0, NOW(), NOW())
      ON CONFLICT ("productId","businessId","schoolId") DO NOTHING
    `;
    const retryRows = await tx.$queryRaw<
      Array<{ id: string; quantityOnHand: number; inventoryValuePaise: number; averageUnitCostPaise: number }>
    >`
      SELECT "id", "quantityOnHand", "inventoryValuePaise", "averageUnitCostPaise"
      FROM "InventoryBalance"
      WHERE "productId" = ${productId}::uuid
        AND "businessId" = ${businessId}::uuid
        AND "schoolId" = ${schoolId}::uuid
      FOR UPDATE
    `;
    const row = retryRows[0]!;
    currentQty = row.quantityOnHand;
    currentVal = row.inventoryValuePaise;
    balanceId = row.id;
  }

  const newQty = currentQty + data.quantity;
  const newVal = currentVal + data.quantity * data.unitCostPaise;
  if (!Number.isSafeInteger(newQty) || newQty > MAX_INT32) {
    throw badRequest("Inventory quantity is too large");
  }
  if (!Number.isSafeInteger(newVal) || newVal > MAX_INT32) {
    throw badRequest("Inventory value is too large");
  }
  const newAvgCost = newQty > 0 ? Math.floor(newVal / newQty) : 0;

  await tx.inventoryBalance.update({
    where: { id: balanceId },
    data: { quantityOnHand: newQty, inventoryValuePaise: newVal, averageUnitCostPaise: newAvgCost },
  });

  const movement = await tx.inventoryMovement.create({
    data: {
      schoolId,
      businessId,
      productId,
      type: "STOCK_IN",
      quantity: data.quantity,
      unitCostPaise: data.unitCostPaise,
      note: data.note,
      createdById: studentId,
    },
  });

  await writeAuditTx(tx, {
    schoolId,
    actorId: studentId,
    action: "CREATE",
    entityType: "INVENTORY_MOVEMENT",
    entityId: movement.id,
    metadata: {
      businessId,
      productId,
      type: "STOCK_IN",
      quantity: data.quantity,
      unitCostPaise: data.unitCostPaise,
    },
  });

  return tx.inventoryBalance.findUniqueOrThrow({
    where: { productId_businessId_schoolId: { productId, businessId, schoolId } },
  });
}

export async function stockIn(
  schoolId: string,
  productId: string,
  studentId: string,
  data: { quantity: number; unitCostPaise: number; note?: string },
) {
  return prisma.$transaction((tx) => stockInTx(tx, schoolId, productId, studentId, data));
}

export async function getInventoryBalance(schoolId: string, productId: string, role: string, userId: string) {
  const product = await verifyProductAccess(prisma as any, schoolId, productId, role, userId, false);
  return prisma.inventoryBalance.findUnique({
    where: { productId_businessId_schoolId: { productId, businessId: product.businessId, schoolId } },
  });
}

export async function getInventoryMovements(schoolId: string, productId: string, role: string, userId: string) {
  await verifyProductAccess(prisma as any, schoolId, productId, role, userId, false);
  return prisma.inventoryMovement.findMany({ where: { schoolId, productId }, orderBy: { createdAt: "desc" } });
}
