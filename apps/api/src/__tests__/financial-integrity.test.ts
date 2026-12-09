import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { createSecondSchool, cleanupSecondSchool, emailFor } from "./helpers.js";

describe("financial integrity", () => {
  let secondSchoolId: string;
  let teacherToken: string;
  let studentToken: string;
  let cohortId: string;
  let teamId: string;
  let businessId: string;
  let productId: string;
  let saleId: string;
  let saleItemId: string;

  beforeAll(async () => {
    const second = await createSecondSchool();
    secondSchoolId = second.school.id;

    const login = await request(app).post("/api/auth/login").send({
      email: second.teacher.email,
      password: "teacherB123",
    });
    teacherToken = login.body.data.token;

    const cohort = await request(app).post("/api/cohorts").set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "fi-cohort-" + Math.random()).send({ name: "Integrity Cohort " + Date.now() });
    cohortId = cohort.body.data.id;

    const team = await request(app).post(`/api/cohorts/${cohortId}/teams`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "fi-team-" + Math.random()).send({ name: "Integrity Team" });
    teamId = team.body.data.id;

    const invitation = await request(app).post(`/api/cohorts/${cohortId}/invitations`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "fi-inv-" + Math.random()).send({ teamId, expiresInHours: 72 });

    const registration = await request(app).post("/api/auth/register-student").set("Idempotency-Key", "fi-reg-" + Math.random()).send({
      invitationToken: invitation.body.data.token,
      name: "Integrity Student",
      username: "integrity_" + Date.now(),
      email: emailFor("integrity_" + Date.now()),
      password: "integrity123",
    });
    studentToken = registration.body.data.token;

    const business = await request(app).post("/api/businesses").set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "fi-biz-" + Math.random()).send({ teamId, name: "Integrity Business" });
    businessId = business.body.data.id;
    await request(app).post(`/api/businesses/${businessId}/approve`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "fi-approve-" + Math.random()).send({});

    const product = await request(app).post(`/api/businesses/${businessId}/products`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "fi-product-" + Math.random()).send({ name: "Integrity Product", unit: "piece" });
    productId = product.body.data.id;
  });

  afterAll(async () => {
    if (secondSchoolId) await cleanupSecondSchool(secondSchoolId).catch(() => {});
  });

  it("rejects monetary values that exceed PostgreSQL integer range", async () => {
    const expense = await request(app).post(`/api/businesses/${businessId}/expenses`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "fi-overflow-expense-" + Math.random()).send({ title: "Too large", amountPaise: 2_147_483_648 });
    expect(expense.status).toBe(400);

    const sale = await request(app).post(`/api/businesses/${businessId}/sales`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "fi-overflow-sale-" + Math.random()).send({ items: [{ productId, quantity: 1, unitSellingPricePaise: 2_147_483_648 }] });
    expect(sale.status).toBe(400);

    const stock = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "fi-overflow-stock-" + Math.random()).send({ quantity: 1, unitCostPaise: 2_147_483_648 });
    expect(stock.status).toBe(400);
  });

  it("weighted-average cost and sale exhaust allocation reconcile exactly", async () => {
    const first = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "fi-stock1-" + Math.random()).send({ quantity: 7, unitCostPaise: 1001 });
    expect(first.status).toBe(201);
    expect(first.body.data.quantityOnHand).toBe(7);
    expect(first.body.data.inventoryValuePaise).toBe(7007);
    expect(first.body.data.averageUnitCostPaise).toBe(1001);

    const second = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "fi-stock2-" + Math.random()).send({ quantity: 3, unitCostPaise: 1002 });
    expect(second.status).toBe(201);
    expect(second.body.data.quantityOnHand).toBe(10);
    expect(second.body.data.inventoryValuePaise).toBe(10013);
    expect(second.body.data.averageUnitCostPaise).toBe(1001);

    const sale = await request(app).post(`/api/businesses/${businessId}/sales`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "fi-sale-" + Math.random()).send({
      items: [{ productId, quantity: 10, unitSellingPricePaise: 2000 }],
    });
    expect(sale.status).toBe(201);
    expect(sale.body.data.totalPaise).toBe(20000);
    saleId = sale.body.data.id;

    const detail = await request(app).get(`/api/sales/${saleId}`).set("Authorization", `Bearer ${studentToken}`);
    expect(detail.body.data.items[0].cogsPaise).toBe(10013);
    expect(detail.body.data.items[0].unitCostPaise).toBe(1001);
    expect(detail.body.data.items[0].costAdjustmentPaise).toBe(3);
    saleItemId = detail.body.data.items[0].id;

    const expense = await request(app).post(`/api/businesses/${businessId}/expenses`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "fi-expense-" + Math.random()).send({ title: "Operating cost", category: "OTHER", amountPaise: 5000 });
    expect(expense.status).toBe(201);

    const summary = await request(app).get(`/api/businesses/${businessId}/summary`).set("Authorization", `Bearer ${studentToken}`);
    expect(summary.status).toBe(200);
    expect(summary.body.data).toMatchObject({
      revenue: 20000,
      cogs: 10013,
      grossProfit: 9987,
      operatingExpenses: 5000,
      netProfit: 4987,
      inventoryQuantity: 0,
      inventoryValue: 0,
    });

    const balance = await request(app).get(`/api/products/${productId}/inventory`).set("Authorization", `Bearer ${studentToken}`);
    expect(balance.body.data.quantityOnHand).toBe(0);
    expect(balance.body.data.inventoryValuePaise).toBe(0);
    expect(balance.body.data.averageUnitCostPaise).toBe(0);
  });

  it("reversing the sale restores inventory and removes it from totals", async () => {
    const reversal = await request(app).post(`/api/sales/${saleId}/reverse`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "fi-reverse-" + Math.random()).send({ reversalNote: "Integrity test reversal" });
    expect(reversal.status).toBe(200);

    const balance = await request(app).get(`/api/products/${productId}/inventory`).set("Authorization", `Bearer ${studentToken}`);
    expect(balance.body.data.quantityOnHand).toBe(10);
    expect(balance.body.data.inventoryValuePaise).toBe(10013);
    expect(balance.body.data.averageUnitCostPaise).toBe(1001);

    const summary = await request(app).get(`/api/businesses/${businessId}/summary`).set("Authorization", `Bearer ${studentToken}`);
    expect(summary.body.data).toMatchObject({
      revenue: 0,
      cogs: 0,
      grossProfit: 0,
      operatingExpenses: 5000,
      netProfit: -5000,
      inventoryQuantity: 10,
      inventoryValue: 10013,
    });
  });

  it("financial database constraints and partial unique indexes exist", async () => {
    const indexes = await prisma.$queryRaw<Array<{ indexname: string }>>`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname IN (
          'ReversalRequest_active_sale_school_unique',
          'ReversalRequest_active_expense_school_unique'
        )
    `;
    expect(indexes.map((row) => row.indexname)).toEqual(expect.arrayContaining([
      "ReversalRequest_active_sale_school_unique",
      "ReversalRequest_active_expense_school_unique",
    ]));

    const constraints = await prisma.$queryRaw<Array<{ conname: string }>>`
      SELECT conname FROM pg_constraint
      WHERE conname IN (
        'ReversalRequest_exactly_one_original',
        'Sale_totalPaise_non_negative',
        'Expense_amountPaise_positive',
        'InventoryBalance_quantityOnHand_non_negative',
        'InventoryBalance_inventoryValuePaise_non_negative',
        'InventoryBalance_averageUnitCostPaise_non_negative',
        'InventoryBalance_zero_state_consistency',
        'InventoryBalance_average_cost_rounding_policy',
        'SaleItem_cogsPaise_equals_qty_times_cost_plus_adjustment',
        'SaleItem_costAdjustmentPaise_non_negative',
        'SaleItem_quantity_positive',
        'SaleItem_unitSellingPricePaise_positive',
        'SaleItem_unitCostPaise_non_negative',
        'SaleItem_revenuePaise_equals_qty_times_price',
        'InventoryMovement_quantity_positive'
      )
    `;
    expect(constraints.map((row) => row.conname)).toEqual(expect.arrayContaining([
      "ReversalRequest_exactly_one_original",
      "Sale_totalPaise_non_negative",
      "Expense_amountPaise_positive",
      "InventoryBalance_quantityOnHand_non_negative",
      "InventoryBalance_inventoryValuePaise_non_negative",
      "InventoryBalance_averageUnitCostPaise_non_negative",
      "InventoryBalance_zero_state_consistency",
      "InventoryBalance_average_cost_rounding_policy",
      "SaleItem_cogsPaise_equals_qty_times_cost_plus_adjustment",
      "SaleItem_costAdjustmentPaise_non_negative",
      "SaleItem_quantity_positive",
      "SaleItem_unitSellingPricePaise_positive",
      "SaleItem_unitCostPaise_non_negative",
      "SaleItem_revenuePaise_equals_qty_times_price",
      "InventoryMovement_quantity_positive",
    ]));
  });

  it("rejects invalid sale-item rows at the database level", async () => {
    const item = await prisma.saleItem.findUniqueOrThrow({ where: { id: saleItemId } });
    expect(item.quantity).toBe(10);

    await expect(
      prisma.$executeRawUnsafe('UPDATE "SaleItem" SET quantity = 0 WHERE id = $1::uuid', saleItemId),
    ).rejects.toThrow();

    const after = await prisma.saleItem.findUniqueOrThrow({ where: { id: saleItemId } });
    expect(after.quantity).toBe(10);
    expect(after.revenuePaise).toBe(20000);
  });

  it("concurrent approve and reject produce one status transition and one audit event", async () => {
    const secondTeam = await prisma.team.create({ data: { schoolId: secondSchoolId, cohortId, name: "Concurrent Review Team " + Date.now() } });
    const pending = await prisma.business.create({
      data: { schoolId: secondSchoolId, teamId: secondTeam.id, name: "Concurrent Review Business", status: "PENDING" },
    });

    const results = await Promise.all([
      request(app).post(`/api/businesses/${pending.id}/approve`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "fi-approve-race-" + Math.random()).send({}),
      request(app).post(`/api/businesses/${pending.id}/reject`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "fi-reject-race-" + Math.random()).send({ note: "Rejected concurrently" }),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);

    const events = await prisma.businessStatusEvent.count({ where: { businessId: pending.id } });
    expect(events).toBe(1);

    const audits = await prisma.auditLog.count({
      where: { schoolId: secondSchoolId, entityType: "BUSINESS", entityId: pending.id },
    });
    expect(audits).toBe(1);
  });
});