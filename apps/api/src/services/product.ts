import prisma from "../lib/prisma.js";
import { notFound, forbidden, conflict } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";
import { acquireBusinessLock } from "./business-lock.js";
import type { Prisma } from "@prisma/client";

/**
 * Verify that a business exists, belongs to the school, and is approved.
 * For students, verify team membership.  Returns the business.
 */
async function verifyBusinessAccess(
  schoolId: string,
  businessId: string,
  role: string,
  userId: string,
  requireApproved: boolean,
) {
  const business = await prisma.business.findUnique({
    where: { id_schoolId: { id: businessId, schoolId } },
    include: {
      team: { include: { members: { where: { userId } } } },
    },
  });
  if (!business) throw notFound("Business not found");

  if (requireApproved && business.status !== "APPROVED") {
    throw forbidden("Business must be approved before performing this action");
  }

  // Students must be team members
  if (role === "STUDENT") {
    if (business.team.members.length === 0) {
      throw forbidden("You are not a member of this business's team");
    }
  }

  return business;
}

function assertProductMutationAllowed(status: string, suspendedMessage: string) {
  if (status === "SUSPENDED") throw forbidden(suspendedMessage);
  if (status !== "APPROVED") {
    throw forbidden("Business must be approved before performing this action");
  }
}

export async function createProductTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  businessId: string,
  studentId: string,
  data: { name: string; description?: string; sku?: string; unit?: string },
) {
  await acquireBusinessLock(tx, businessId);

  const business = await tx.business.findUnique({
    where: { id_schoolId: { id: businessId, schoolId } },
    include: { team: { include: { members: { where: { userId: studentId } } } } },
  });
  if (!business) throw notFound("Business not found");
  assertProductMutationAllowed(business.status, "Business is suspended; new products cannot be created");
  if (business.team.members.length === 0) {
    throw forbidden("You are not a member of this business's team");
  }

  try {
    const product = await tx.product.create({
      data: {
        schoolId,
        businessId,
        name: data.name,
        description: data.description,
        sku: data.sku || null,
        unit: data.unit ?? "piece",
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId: studentId,
      action: "CREATE",
      entityType: "PRODUCT",
      entityId: product.id,
      metadata: {
        businessId,
        name: product.name,
        sku: product.sku,
        unit: product.unit,
      },
    });
    return product;
  } catch (e: unknown) {
    const err = e as { code?: string };
    if (err.code === "P2002") {
      throw conflict("A product with this name or SKU already exists in this business");
    }
    throw e;
  }
}

export async function createProduct(
  schoolId: string,
  businessId: string,
  studentId: string,
  data: { name: string; description?: string; sku?: string; unit?: string },
) {
  return prisma.$transaction((tx) => createProductTx(tx, schoolId, businessId, studentId, data));
}

/**
 * List products for a business.  Teachers can view any business in
 * their school; students can view products for their own teams' businesses.
 */
export async function getProducts(
  schoolId: string,
  businessId: string,
  role: string,
  userId: string,
) {
  await verifyBusinessAccess(schoolId, businessId, role, userId, false);
  return prisma.product.findMany({
    where: { schoolId, businessId },
    include: { inventoryBalance: { select: { quantityOnHand: true, averageUnitCostPaise: true } } },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Get a single product.  Verifies school and team membership (for students).
 */
export async function getProduct(schoolId: string, productId: string, role: string, userId: string) {
  const product = await prisma.product.findFirst({
    where: { id: productId, schoolId },
    include: {
      business: {
        include: { team: { include: { members: { where: { userId } } } } },
      },
      inventoryBalance: true,
    },
  });
  if (!product) throw notFound("Product not found");

  if (role === "STUDENT") {
    if (product.business.team.members.length === 0) {
      throw forbidden("You do not have access to this product");
    }
  }

  return product;
}

export async function updateProductTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  productId: string,
  studentId: string,
  data: { name?: string; description?: string; sku?: string; unit?: string; isActive?: boolean },
) {
  const initial = await tx.product.findFirst({
    where: { id: productId, schoolId },
    select: { businessId: true },
  });
  if (!initial) throw notFound("Product not found");

  await acquireBusinessLock(tx, initial.businessId);

  const product = await tx.product.findFirst({
    where: { id: productId, schoolId },
    include: {
      business: {
        include: { team: { include: { members: { where: { userId: studentId } } } } },
      },
    },
  });
  if (!product) throw notFound("Product not found");

  assertProductMutationAllowed(product.business.status, "Business is suspended; products cannot be modified");
  if (product.business.team.members.length === 0) {
    throw forbidden("You are not a member of this business's team");
  }

  const changedFields = Object.entries(data)
    .filter(([, value]) => value !== undefined)
    .map(([key]) => key);

  try {
    const updated = await tx.product.update({
      where: { id: productId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.sku !== undefined && { sku: data.sku || null }),
        ...(data.unit !== undefined && { unit: data.unit }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId: studentId,
      action: "UPDATE",
      entityType: "PRODUCT",
      entityId: productId,
      metadata: {
        businessId: product.businessId,
        changedFields,
      },
    });
    return updated;
  } catch (e: unknown) {
    const err = e as { code?: string };
    if (err.code === "P2002") {
      throw conflict("A product with this name or SKU already exists in this business");
    }
    throw e;
  }
}

export async function updateProduct(
  schoolId: string,
  productId: string,
  studentId: string,
  data: { name?: string; description?: string; sku?: string; unit?: string; isActive?: boolean },
) {
  return prisma.$transaction((tx) => updateProductTx(tx, schoolId, productId, studentId, data));
}