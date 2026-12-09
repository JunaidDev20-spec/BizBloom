import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../app.js";
import { findDemoAccount } from "../lib/demo-accounts.js";
import { emailFor } from "./helpers.js";

import prisma from "../lib/prisma.js";

describe("expense concurrency", () => {
  let teacherToken: string;
  let studentToken: string;
  let businessId: string;
  let cohortId: string;
  let teamId: string;
  let schoolId: string;

  beforeAll(async () => {
    const t = await request(app).post("/api/auth/login").set("Idempotency-Key", "setup-" + Math.random()).send({ email: findDemoAccount("TEACHER")!.email, password: findDemoAccount("TEACHER")!.password });
    teacherToken = t.body.data.token;
    schoolId = t.body.data.user.schoolId;
    const cRes = await request(app).post("/api/cohorts").set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "c-" + Math.random()).send({ name: "ExpConc " + Date.now() });
    cohortId = cRes.body.data.id;
    const tRes = await request(app).post(`/api/cohorts/${cohortId}/teams`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "t-" + Math.random()).send({ name: "ExpTeam" });
    teamId = tRes.body.data.id;
    const invRes = await request(app).post(`/api/cohorts/${cohortId}/invitations`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "inv-" + Math.random()).send({ teamId, expiresInHours: 72 });
    const regRes = await request(app).post("/api/auth/register-student").set("Idempotency-Key", "reg-" + Math.random()).send({ invitationToken: invRes.body.data.token, name: "Exp Student", username: "expconc_" + Date.now(),
      email: emailFor("expconc_" + Date.now()), password: "password123" });
    studentToken = regRes.body.data.token;
    const bRes = await request(app).post("/api/businesses").set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "b-" + Math.random()).send({ teamId, name: "Exp Biz" });
    businessId = bRes.body.data.id;
    await request(app).post(`/api/businesses/${businessId}/approve`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", "ap-" + Math.random()).send({});
  });

  beforeEach(async () => {
    await prisma.expense.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.idempotencyKey.deleteMany({ where: { schoolId, operation: "EXPENSE_CREATE" } }).catch(() => {});
  });

  afterAll(async () => {
    await prisma.expense.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.businessStatusEvent.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.business.deleteMany({ where: { id: businessId } }).catch(() => {});
    await prisma.idempotencyKey.deleteMany({ where: { schoolId } }).catch(() => {});
  });

  it("identical concurrent expenses produce one expense", async () => {
    const key = "conc-exp-" + Math.random();
    const payload = { title: "Exp", amountPaise: 500, category: "OTHER" };
    const n = 10;
    const gate = { release: null as (() => void) | null };
    const barrier = new Promise<void>((resolve) => { gate.release = resolve; });
    const tasks = Array.from({ length: n }, async () => {
      await barrier;
      return request(app).post(`/api/businesses/${businessId}/expenses`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send(payload);
    });
    gate.release!();
    const results = await Promise.all(tasks);
    const expenses = await prisma.expense.findMany({ where: { businessId } });
    expect(expenses.length).toBe(1);
  });

  it("conflicting concurrent expenses produce at most one expense", async () => {
    const key = "conflict-exp-" + Math.random();
    const n = 10;
    const gate = { release: null as (() => void) | null };
    const barrier = new Promise<void>((resolve) => { gate.release = resolve; });
    const tasks = Array.from({ length: n }, async (_, i) => {
      await barrier;
      return request(app).post(`/api/businesses/${businessId}/expenses`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ title: "Exp" + i, amountPaise: 500 + i, category: "OTHER" });
    });
    gate.release!();
    await Promise.all(tasks);
    const expenses = await prisma.expense.findMany({ where: { businessId } });
    expect(expenses.length).toBeLessThanOrEqual(1);
  });
});
