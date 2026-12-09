import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import { findDemoAccount } from "../lib/demo-accounts.js";
import { emailFor } from "./helpers.js";

import prisma from "../lib/prisma.js";
import crypto from "crypto";

describe("idempotency wrapper", () => {
  let teacherToken: string;
  let schoolId: string;
  let productId: string;
  let product2Id: string;
  let businessId: string;
  let cohortId: string;
  let teamId: string;
  let studentToken: string;
  let studentId: string;
  let studentSchoolId: string;

  beforeAll(async () => {
    const t = await request(app).post("/api/auth/login").set("Idempotency-Key", "setup-" + Math.random()).send({ email: findDemoAccount("TEACHER")!.email, password: findDemoAccount("TEACHER")!.password });
    teacherToken = t.body.data.token;
    schoolId = t.body.data.user.schoolId;

    const cRes = await request(app).post("/api/cohorts").set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "c-" + Math.random()).send({ name: "Idem Cohort " + Date.now() });
    cohortId = cRes.body.data.id;
    const tRes = await request(app).post(`/api/cohorts/${cohortId}/teams`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "t-" + Math.random()).send({ name: "Idem Team" });
    teamId = tRes.body.data.id;

    const invRes = await request(app).post(`/api/cohorts/${cohortId}/invitations`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "inv-" + Math.random()).send({ teamId, expiresInHours: 72 });
    const token = invRes.body.data.token;
    const regRes = await request(app).post("/api/auth/register-student").set("Idempotency-Key", "reg-" + Math.random()).send({ invitationToken: token, name: "Idem Student", username: "idem_" + Date.now(),
      email: emailFor("idem_" + Date.now()), password: "password123" });
    studentToken = regRes.body.data.token;
    studentId = regRes.body.data.user.id;
    studentSchoolId = regRes.body.data.user.schoolId;

    const bRes = await request(app).post("/api/businesses").set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "b-" + Math.random()).send({ teamId, name: "Idem Biz" });
    businessId = bRes.body.data.id;
    await request(app).post(`/api/businesses/${businessId}/approve`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "ap-" + Math.random()).send({});

    const pRes = await request(app).post(`/api/businesses/${businessId}/products`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "p-" + Math.random()).send({ name: "Idem Product", unit: "piece" });
    productId = pRes.body.data.id;
    const p2Res = await request(app).post(`/api/businesses/${businessId}/products`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "p2-" + Math.random()).send({ name: "Idem Product 2", unit: "piece" });
    product2Id = p2Res.body.data.id;
  });

  afterAll(async () => {
    await prisma.inventoryMovement.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.inventoryBalance.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.product.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.businessStatusEvent.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.business.deleteMany({ where: { id: businessId } }).catch(() => {});
    await prisma.idempotencyKey.deleteMany({ where: { schoolId } }).catch(() => {});
  });

  it("missing key returns 400", async () => {
    const res = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).send({ quantity: 5, unitCostPaise: 100 });
    expect(res.status).toBe(400);
  });

  it("invalid key returns 400", async () => {
    const res = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "   ").send({ quantity: 5, unitCostPaise: 100 });
    expect(res.status).toBe(400);
  });

  it("new key executes stock-in", async () => {
    const key = "stock-" + Math.random();
    const res = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 5, unitCostPaise: 100 });
    expect(res.status).toBe(201);
    expect(res.body.data.quantityOnHand).toBe(5);
  });

  it("same key + same payload replays original response", async () => {
    const key = "replay-" + Math.random();
    const first = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 3, unitCostPaise: 200 });
    expect(first.status).toBe(201);
    const second = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 3, unitCostPaise: 200 });
    expect(second.status).toBe(201);
    expect(second.body.data.quantityOnHand).toBe(first.body.data.quantityOnHand);
  });

  it("same key + different payload returns 409", async () => {
    const key = "conflict-" + Math.random();
    await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 2, unitCostPaise: 100 });
    const res = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 9, unitCostPaise: 100 });
    expect(res.status).toBe(409);
  });

  it("same key on a different product returns 409", async () => {
    const key = "cross-product-" + Math.random();
    const first = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 1, unitCostPaise: 100 });
    expect(first.status).toBe(201);
    const second = await request(app).post(`/api/products/${product2Id}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 1, unitCostPaise: 100 });
    expect(second.status).toBe(409);
  });

  it("idempotency record is COMPLETED with stored response", async () => {
    const key = "completed-" + Math.random();
    await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 1, unitCostPaise: 100 });
    const rec = await prisma.idempotencyKey.findFirst({ where: { key, operation: "STOCK_IN" } });
    expect(rec?.status).toBe("COMPLETED");
    expect(rec?.responseStatus).toBe(201);
  });

  it("callback failure rolls back idempotency claim", async () => {
    const key = "fail-" + Math.random();
    const res = await request(app).post(`/api/products/00000000-0000-0000-0000-000000000000/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 1, unitCostPaise: 100 });
    expect(res.status).not.toBe(201);
    const rec = await prisma.idempotencyKey.findFirst({ where: { key, operation: "STOCK_IN" } });
    expect(rec).toBeNull();
  });

  it("retry after rollback succeeds", async () => {
    const key = "retry-" + Math.random();
    await request(app).post(`/api/products/00000000-0000-0000-0000-000000000000/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 1, unitCostPaise: 100 });
    const res = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 1, unitCostPaise: 100 });
    expect(res.status).toBe(201);
  });

  it("stale PROCESSING record is reclaimed", async () => {
    const key = "legacy-" + Math.random();
    const hash = crypto.createHash("sha256").update(JSON.stringify({ productId, quantity: 1, unitCostPaise: 100 })).digest("hex");
    await prisma.idempotencyKey.create({
      data: { schoolId: studentSchoolId, userId: studentId, operation: "STOCK_IN", key, requestHash: hash, status: "PROCESSING", expiresAt: new Date(Date.now() + 3600000) },
    });
    const res = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 1, unitCostPaise: 100 });
    expect(res.status).toBe(201);
    const rec = await prisma.idempotencyKey.findFirst({ where: { key, operation: "STOCK_IN" } });
    expect(rec?.status).toBe("COMPLETED");
  });

  it("expired key returns 409 and is marked EXPIRED", async () => {
    const key = "expired-" + Math.random();
    const hash = crypto.createHash("sha256").update(JSON.stringify({ productId, quantity: 1, unitCostPaise: 100 })).digest("hex");
    
    await prisma.idempotencyKey.create({
      data: { schoolId: studentSchoolId, userId: studentId, operation: "STOCK_IN", key, requestHash: hash, status: "COMPLETED", responseStatus: 201, responseBody: {}, expiresAt: new Date(Date.now() - 3600000) },
    });
    const res = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 1, unitCostPaise: 100 });
    expect(res.status).toBe(409);
    const rec = await prisma.idempotencyKey.findFirst({ where: { key, operation: "STOCK_IN" } });
    expect(rec?.status).toBe("EXPIRED");
  });

  it("original status and body replayed exactly", async () => {
    const key = "exact-" + Math.random();
    const first = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 2, unitCostPaise: 150 });
    const second = await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 2, unitCostPaise: 150 });
    expect(second.status).toBe(first.status);
    expect(second.body).toEqual(first.body);
  });
});

