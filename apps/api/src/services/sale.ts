import prisma from "../lib/prisma.js";
import { notFound, forbidden, conflict, badRequest } from "../lib/errors.js";
import type { Prisma } from "@prisma/client";
import { writeAuditTx } from "./audit.js";
import { acquireBusinessLock } from "./business-lock.js";

const MAX_INT32 = 2_147_483_647;

async function verifySaleAccess(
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
      throw forbidden("Business is suspended; new sales are not allowed");
    }
    if (business.status !== "APPROVED") throw forbidden("Business must be approved to record sales");
  }
  if (role === "STUDENT" && business.team.members.length === 0) {
    throw forbidden("You are not a member of this business's team");
  }
  return business;
}

export async function createSaleTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  businessId: string,
  studentId: string,
  data: { items: Array<{ productId: string; quantity: number; unitSellingPricePaise: number }>; note?: string },
) {
  await acquireBusinessLock(tx, businessId);
  await verifySaleAccess(tx, schoolId, businessId, "STUDENT", studentId, true);

  const aggregated = new Map<string, { productId: string; quantity: number; unitSellingPricePaise: number }>();
  for (const item of data.items) {
    const existing = aggregated.get(item.productId);
    if (existing) {
      if (existing.unitSellingPricePaise !== item.unitSellingPricePaise) {
        throw badRequest(`Product ${item.productId} appears with different prices; cannot aggregate`);
      }
      existing.quantity += item.quantity;
    } else {
      aggregated.set(item.productId, { ...item });
    }
  }
  const items = Array.from(aggregated.values());
  items.sort((a, b) => a.productId.localeCompare(b.productId));
  if (items.length === 0) throw badRequest("A sale must contain at least one item");

  const productMap = new Map<string, { product: any; balance: { id: string; qty: number; val: number; avg: number } }>();
  const productIds = items.map((i) => i.productId);
  const products = await tx.product.findMany({
    where: { id: { in: productIds }, schoolId, businessId },
  });

  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product) throw notFound(`Product ${item.productId} not found in this business`);
    if (!product.isActive) throw forbidden(`Product ${product.name} is inactive and cannot be sold`);

    const lockedRows = await tx.$queryRaw<
      Array<{ id: string; quantityOnHand: number; inventoryValuePaise: number; averageUnitCostPaise: number }>
    >`
      SELECT "id", "quantityOnHand", "inventoryValuePaise", "averageUnitCostPaise"
      FROM "InventoryBalance"
      WHERE "productId" = ${item.productId}::uuid
        AND "businessId" = ${businessId}::uuid
        AND "schoolId" = ${schoolId}::uuid
      FOR UPDATE
    `;
    const balance = lockedRows[0] ?? null;
    if (!balance) throw badRequest(`No inventory for product ${product.name}`);
    if (balance.quantityOnHand < item.quantity) {
      throw badRequest(`Insufficient stock for ${product.name}: have ${balance.quantityOnHand}, need ${item.quantity}`);
    }
    productMap.set(item.productId, {
      product,
      balance: { id: balance.id, qty: balance.quantityOnHand, val: balance.inventoryValuePaise, avg: balance.averageUnitCostPaise },
    });
  }

  const saleItems: Array<any> = [];
  for (const item of items) {
    const ctx = productMap.get(item.productId)!;
    const balance = ctx.balance;
    let cogsPaise: number;
    let costAdjustmentPaise: number;
    const unitCostPaise = balance.avg;
    if (balance.qty - item.quantity === 0) {
      cogsPaise = balance.val;
      costAdjustmentPaise = cogsPaise - item.quantity * unitCostPaise;
    } else {
      cogsPaise = item.quantity * unitCostPaise;
      costAdjustmentPaise = 0;
    }
    const revenuePaise = item.quantity * item.unitSellingPricePaise;
    if (!Number.isSafeInteger(revenuePaise) || revenuePaise > MAX_INT32) {
      throw badRequest(`Sale item total for product ${item.productId} is too large`);
    }

    const movement = await tx.inventoryMovement.create({
      data: {
        schoolId,
        businessId,
        productId: item.productId,
        type: "SALE",
        quantity: item.quantity,
        unitCostPaise,
        note: data.note,
        createdById: studentId,
      },
    });

    const affected = await tx.$executeRaw`
      UPDATE "InventoryBalance"
      SET "quantityOnHand" = "quantityOnHand" - ${item.quantity},
          "inventoryValuePaise" = "inventoryValuePaise" - ${cogsPaise},
          "averageUnitCostPaise" = CASE
            WHEN "quantityOnHand" - ${item.quantity} > 0
            THEN FLOOR(("inventoryValuePaise" - ${cogsPaise})::BIGINT / ("quantityOnHand" - ${item.quantity}))
            ELSE 0
          END
      WHERE "id" = ${balance.id}::uuid AND "quantityOnHand" >= ${item.quantity}
    `;
    if (affected === 0) throw badRequest(`Insufficient stock for product (concurrent sale detected)`);

    saleItems.push({
      productId: item.productId,
      quantity: item.quantity,
      unitSellingPricePaise: item.unitSellingPricePaise,
      unitCostPaise,
      revenuePaise,
      cogsPaise,
      costAdjustmentPaise,
      movementId: movement.id,
    });
  }

  const totalPaise = saleItems.reduce((sum, si) => sum + si.revenuePaise, 0);
  if (!Number.isSafeInteger(totalPaise) || totalPaise > MAX_INT32) {
    throw badRequest("Sale total is too large");
  }
  const sale = await tx.sale.create({
    data: {
      schoolId,
      businessId,
      soldById: studentId,
      totalPaise,
      note: data.note,
    },
  });

  for (const si of saleItems) {
    await tx.saleItem.create({
      data: {
        schoolId,
        businessId,
        saleId: sale.id,
        productId: si.productId,
        quantity: si.quantity,
        unitSellingPricePaise: si.unitSellingPricePaise,
        unitCostPaise: si.unitCostPaise,
        revenuePaise: si.revenuePaise,
        cogsPaise: si.cogsPaise,
        costAdjustmentPaise: si.costAdjustmentPaise,
        inventoryMovementId: si.movementId,
      },
    });
  }

  await writeAuditTx(tx, {
    schoolId,
    actorId: studentId,
    action: "CREATE",
    entityType: "SALE",
    entityId: sale.id,
    metadata: {
      businessId,
      totalPaise,
      itemCount: saleItems.length,
    },
  });

  return tx.sale.findUniqueOrThrow({
    where: { id_businessId_schoolId: { id: sale.id, businessId, schoolId } },
    include: { items: { include: { product: { select: { name: true } } } } },
  });
}

export async function createSale(
  schoolId: string,
  businessId: string,
  studentId: string,
  data: { items: Array<{ productId: string; quantity: number; unitSellingPricePaise: number }>; note?: string },
) {
  return prisma.$transaction((tx) => createSaleTx(tx, schoolId, businessId, studentId, data));
}

export async function getSales(schoolId: string, businessId: string, role: string, userId: string) {
  await verifySaleAccess(prisma as any, schoolId, businessId, role, userId, false);
  return prisma.sale.findMany({
    where: { schoolId, businessId },
    include: { items: { include: { product: { select: { name: true } } } }, soldBy: { select: { name: true } } },
    orderBy: { soldAt: "desc" },
  });
}

export async function getSale(schoolId: string, saleId: string, role: string, userId: string) {
  const sale = await prisma.sale.findFirst({
    where: { id: saleId, schoolId },
    include: {
      items: { include: { product: { select: { name: true } } } },
      business: { include: { team: { include: { members: { where: { userId } } } } } },
      soldBy: { select: { name: true, username: true } },
    },
  });
  if (!sale) throw notFound("Sale not found");
  if (role === "STUDENT" && sale.business.team.members.length === 0) throw forbidden("You do not have access to this sale");
  return sale;
}

export interface ReverseSaleOptions {
  allowSuspended?: boolean;
  actorRole?: string;
  reversalRequestId?: string;
}

export async function reverseSaleTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  saleId: string,
  userId: string,
  note?: string,
  options: ReverseSaleOptions = {},
) {
  const initial = await tx.sale.findFirst({
    where: { id: saleId, schoolId },
    select: { businessId: true },
  });
  if (!initial) throw notFound("Sale not found");
  await acquireBusinessLock(tx, initial.businessId);

  const sale = await tx.sale.findFirst({
    where: { id: saleId, schoolId },
    include: { items: true, business: { include: { team: { include: { members: { where: { userId } } } } } } },
  });
  if (!sale) throw notFound("Sale not found");
  if (sale.status !== "COMPLETED") throw conflict("Sale has already been reversed");

  if (sale.business.status === "SUSPENDED" && !options.allowSuspended) {
    throw forbidden("Business is suspended; a teacher-approved reversal request is required");
  }
  if (sale.business.status !== "APPROVED" && !options.allowSuspended) {
    throw forbidden("Business must be approved to reverse sales");
  }
  if (!options.allowSuspended) {
    if (options.actorRole && options.actorRole !== "STUDENT") {
      throw forbidden("Only team members may reverse sales");
    }
    if (sale.business.team.members.length === 0) {
      throw forbidden("You do not have access to reverse this sale");
    }
  }

  const claimed = await tx.sale.updateMany({
    where: { id: saleId, schoolId, status: "COMPLETED" },
    data: { status: "REVERSED", reversedAt: new Date(), reversedById: userId, reversalNote: note },
  });
  if (claimed.count === 0) throw conflict("Sale has already been reversed");

  const businessId = sale.businessId;
  for (const item of sale.items) {
    const balance = await tx.inventoryBalance.findUnique({
      where: { productId_businessId_schoolId: { productId: item.productId, businessId, schoolId } },
    });
    if (!balance) throw new Error("Inventory balance not found during reversal");
    const newQty = balance.quantityOnHand + item.quantity;
    const newVal = balance.inventoryValuePaise + item.cogsPaise;
    if (!Number.isSafeInteger(newQty) || newQty > MAX_INT32) {
      throw badRequest(`Inventory quantity for product ${item.productId} is too large`);
    }
    if (!Number.isSafeInteger(newVal) || newVal > MAX_INT32) {
      throw badRequest(`Inventory value for product ${item.productId} is too large`);
    }
    const newAvg = newQty > 0 ? Math.floor(newVal / newQty) : 0;
    await tx.inventoryBalance.update({
      where: { id: balance.id },
      data: { quantityOnHand: newQty, inventoryValuePaise: newVal, averageUnitCostPaise: newAvg },
    });
    await tx.inventoryMovement.create({
      data: {
        schoolId,
        businessId,
        productId: item.productId,
        type: "REVERSAL_IN",
        quantity: item.quantity,
        unitCostPaise: item.unitCostPaise,
        note: `Reversal of sale ${saleId}${note ? ": " + note : ""}`,
        createdById: userId,
        reversalOfId: item.inventoryMovementId,
      },
    });
  }

  await writeAuditTx(tx, {
    schoolId,
    actorId: userId,
    action: "REVERSE",
    entityType: "SALE",
    entityId: saleId,
    metadata: {
      businessId,
      originalSaleId: saleId,
      reversalType: "SALE",
      totalPaise: sale.totalPaise,
      reversalRequestId: options.reversalRequestId ?? null,
    },
  });

  return tx.sale.findUniqueOrThrow({
    where: { id_businessId_schoolId: { id: saleId, businessId, schoolId } },
    include: { items: { include: { product: { select: { name: true } } } }, soldBy: { select: { name: true } } },
  });
}

export async function reverseSale(
  schoolId: string,
  saleId: string,
  userId: string,
  note?: string,
  role = "STUDENT",
  options: Omit<ReverseSaleOptions, "actorRole"> = {},
) {
  return prisma.$transaction((tx) =>
    reverseSaleTx(tx, schoolId, saleId, userId, note, { ...options, actorRole: role }),
  );
}
