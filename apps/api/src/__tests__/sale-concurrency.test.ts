import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../app.js";
import { findDemoAccount } from "../lib/demo-accounts.js";
import { emailFor } from "./helpers.js";

import prisma from "../lib/prisma.js";

describe("sale concurrency", () => {
  let teacherToken: string;
  let studentToken: string;
  let businessId: string;
  let productId: string;
  let cohortId: string;
  let teamId: string;
  let schoolId: string;
  let studentId: string;

  beforeAll(async () => {
    const t = await request(app).post("/api/auth/login").set("Idempotency-Key", "setup-" + Math.random()).send({ email: findDemoAccount("TEACHER")!.email, password: findDemoAccount("TEACHER")!.password });
    teacherToken = t.body.data.token;
    schoolId = t.body.data.user.schoolId;

    const cRes = await request(app).post("/api/cohorts").set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "c-" + Math.random()).send({ name: "SaleConc " + Date.now() });
    cohortId = cRes.body.data.id;
    const tRes = await request(app).post(`/api/cohorts/${cohortId}/teams`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "t-" + Math.random()).send({ name: "SaleTeam" });
    teamId = tRes.body.data.id;

    const invRes = await request(app).post(`/api/cohorts/${cohortId}/invitations`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "inv-" + Math.random()).send({ teamId, expiresInHours: 72 });
    const regRes = await request(app).post("/api/auth/register-student").set("Idempotency-Key", "reg-" + Math.random()).send({ invitationToken: invRes.body.data.token, name: "Sale Student", username: "saleconc_" + Date.now(),
      email: emailFor("saleconc_" + Date.now()), password: "password123" });
    studentToken = regRes.body.data.token;
    studentId = regRes.body.data.user.id;

    const bRes = await request(app).post("/api/businesses").set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "b-" + Math.random()).send({ teamId, name: "Sale Biz" });
    businessId = bRes.body.data.id;
    await request(app).post(`/api/businesses/${businessId}/approve`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "ap-" + Math.random()).send({});
    const pRes = await request(app).post(`/api/businesses/${businessId}/products`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "p-" + Math.random()).send({ name: "Sale Product", unit: "piece" });
    productId = pRes.body.data.id;
    await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "si-" + Math.random()).send({ quantity: 100, unitCostPaise: 1000 });
  });

  beforeEach(async () => {
    await prisma.saleItem.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.sale.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.idempotencyKey.deleteMany({ where: { businessId: undefined, schoolId, userId: studentId, operation: { in: ["SALE_CREATE", "SALE_REVERSE"] } } }).catch(() => {});
    // reset inventory
    await prisma.inventoryBalance.updateMany({ where: { businessId }, data: { quantityOnHand: 100, inventoryValuePaise: 100000, averageUnitCostPaise: 1000 } }).catch(() => {});
    await prisma.inventoryMovement.deleteMany({ where: { businessId, type: "SALE" } }).catch(() => {});
    await prisma.inventoryMovement.deleteMany({ where: { businessId, type: "REVERSAL_IN" } }).catch(() => {});
  });

  afterAll(async () => {
    await prisma.saleItem.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.sale.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.inventoryMovement.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.inventoryBalance.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.product.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.businessStatusEvent.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.business.deleteMany({ where: { id: businessId } }).catch(() => {});
    await prisma.idempotencyKey.deleteMany({ where: { schoolId } }).catch(() => {});
  });

  it("identical concurrent sales produce one sale", async () => {
    const key = "conc-sale-" + Math.random();
    const payload = { items: [{ productId, quantity: 2, unitSellingPricePaise: 2000 }] };
    const n = 10;
    const gate = { release: null as (() => void) | null };
    const barrier = new Promise<void>((resolve) => { gate.release = resolve; });
    const tasks = Array.from({ length: n }, async () => {
      await barrier;
      return request(app).post(`/api/businesses/${businessId}/sales`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send(payload);
    });
    gate.release!();
    const results = await Promise.all(tasks);
    const sales = await prisma.sale.findMany({ where: { businessId } });
    expect(sales.length).toBe(1);
    const movements = await prisma.inventoryMovement.findMany({ where: { businessId, type: "SALE" } });
    expect(movements.length).toBe(1);
  });

  it("conflicting concurrent sales produce at most one sale", async () => {
    const key = "conflict-sale-" + Math.random();
    const n = 10;
    const gate = { release: null as (() => void) | null };
    const barrier = new Promise<void>((resolve) => { gate.release = resolve; });
    const tasks = Array.from({ length: n }, async (_, i) => {
      await barrier;
      const qty = (i % 2 === 0) ? 1 : 2;
      return request(app).post(`/api/businesses/${businessId}/sales`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ items: [{ productId, quantity: qty, unitSellingPricePaise: 2000 }] });
    });
    gate.release!();
    const results = await Promise.all(tasks);
    const sales = await prisma.sale.findMany({ where: { businessId } });
    expect(sales.length).toBeLessThanOrEqual(1);
  });
});
