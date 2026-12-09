import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { createSecondSchool, cleanupSecondSchool, emailFor } from "./helpers.js";
import { findDemoAccount } from "../lib/demo-accounts.js";

/**
 * Teacher-controlled business suspension tests.
 *
 * These tests verify authorization, validation, transactional status-event
 * and audit creation, financial restrictions after suspension, and the
 * advisory-lock serialization between suspension and financial mutations.
 */

let teacherToken: string;
let teacherId: string;
let schoolId: string;
let teacherBToken: string;
let secondSchool: Awaited<ReturnType<typeof createSecondSchool>>;

let cohortId: string;
let teamId: string;
let pendingTeamId: string;
let studentToken: string;
let studentId: string;
let pendingStudentToken: string;
let pendingStudentId: string;

let businessId: string;
let pendingBusinessId: string;
let productId: string;
let saleId: string;
let expenseId: string;
let racingSaleSucceeded = false;

interface Scenario {
  businessId: string;
  studentToken: string;
  studentId: string;
  productId?: string;
  saleId?: string;
  expenseId?: string;
  requestId?: string;
}

let expenseRace: Scenario;
let stockRace: Scenario;
let saleReverseRace: Scenario;
let expenseReverseRace: Scenario;
let approvalRace: Scenario;
let eventFailure: Scenario;
let auditFailure: Scenario;

const created = {
  users: [] as string[],
  cohorts: [] as string[],
  teams: [] as string[],
  invitations: [] as string[],
  businesses: [] as string[],
  products: [] as string[],
  secondSchoolId: "",
};

function key(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function login(email: string, password: string) {
  const res = await request(app)
    .post("/api/auth/login")
    .set("Idempotency-Key", key("login"))
    .send({ email, password });
  expect(res.status).toBe(200);
  return { token: res.body.data.token as string, schoolId: res.body.data.user.schoolId as string };
}

async function createStudent(teamId: string, name: string, username: string) {
  const inv = await request(app)
    .post(`/api/cohorts/${cohortId}/invitations`)
    .set("Authorization", `Bearer ${teacherToken}`)
    .set("Idempotency-Key", key("inv"))
    .send({ teamId, expiresInHours: 24 });
  expect(inv.status).toBe(201);
  created.invitations.push(inv.body.data.invitation.id);

  const reg = await request(app)
    .post("/api/auth/register-student")
    .set("Idempotency-Key", key("reg"))
    .send({ invitationToken: inv.body.data.token, name, username, email: emailFor(username), password: "suspension123" });
  expect(reg.status).toBe(201);
  created.users.push(reg.body.data.user.id);
  return { token: reg.body.data.token as string, id: reg.body.data.user.id as string };
}

async function post(path: string, token: string, body: string | object | undefined, prefix = "req") {
  return request(app)
    .post(path)
    .set("Authorization", `Bearer ${token}`)
    .set("Idempotency-Key", key(prefix))
    .send(body);
}

function suspendScenario(scenario: Scenario, reason: string, prefix = "suspend") {
  return request(app)
    .post(`/api/teacher/businesses/${scenario.businessId}/suspend`)
    .set("Authorization", `Bearer ${teacherToken}`)
    .set("Idempotency-Key", key(prefix))
    .send({ reason });
}

async function installBusinessStatusEventFailure(businessId: string) {
  await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS youthbiz_test_fail_business_status_event ON "BusinessStatusEvent"');
  await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS youthbiz_test_fail_business_status_event()');
  await prisma.$executeRawUnsafe(`
    CREATE FUNCTION youthbiz_test_fail_business_status_event()
    RETURNS trigger AS $$
    BEGIN
      IF NEW."businessId" = '${businessId}'::uuid THEN
        RAISE EXCEPTION 'forced BusinessStatusEvent failure';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER youthbiz_test_fail_business_status_event
    BEFORE INSERT ON "BusinessStatusEvent"
    FOR EACH ROW EXECUTE FUNCTION youthbiz_test_fail_business_status_event();
  `);
}

async function removeBusinessStatusEventFailure() {
  await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS youthbiz_test_fail_business_status_event ON "BusinessStatusEvent"');
  await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS youthbiz_test_fail_business_status_event()');
}

async function installAuditLogFailure(businessId: string) {
  await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS youthbiz_test_fail_audit_log ON "AuditLog"');
  await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS youthbiz_test_fail_audit_log()');
  await prisma.$executeRawUnsafe(`
    CREATE FUNCTION youthbiz_test_fail_audit_log()
    RETURNS trigger AS $$
    BEGIN
      IF NEW."entityId" = '${businessId}'::uuid AND NEW."action" = 'SUSPEND' THEN
        RAISE EXCEPTION 'forced AuditLog failure';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER youthbiz_test_fail_audit_log
    BEFORE INSERT ON "AuditLog"
    FOR EACH ROW EXECUTE FUNCTION youthbiz_test_fail_audit_log();
  `);
}

async function removeAuditLogFailure() {
  await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS youthbiz_test_fail_audit_log ON "AuditLog"');
  await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS youthbiz_test_fail_audit_log()');
}

async function createScenario(label: string): Promise<Scenario> {
  const teamRes = await post(`/api/cohorts/${cohortId}/teams`, teacherToken, { name: `${label} Team ${Date.now()}` }, "team");
  expect(teamRes.status).toBe(201);
  const scenarioTeamId = teamRes.body.data.id as string;
  created.teams.push(scenarioTeamId);

  const slug = label.replace(/[^a-z0-9]/gi, "").toLowerCase();
  const username = `${slug}${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const student = await createStudent(scenarioTeamId, `${label} Student`, username);

  const bizRes = await post("/api/businesses", student.token, {
    teamId: scenarioTeamId,
    name: `${label} Biz ${Date.now()}`,
  }, "biz");
  expect(bizRes.status).toBe(201);
  const scenarioBusinessId = bizRes.body.data.id as string;
  created.businesses.push(scenarioBusinessId);
  expect((await post(`/api/businesses/${scenarioBusinessId}/approve`, teacherToken, {}, "approve")).status).toBe(200);

  return { businessId: scenarioBusinessId, studentToken: student.token, studentId: student.id };
}

async function addProduct(scenario: Scenario, label: string): Promise<string> {
  const res = await post(`/api/businesses/${scenario.businessId}/products`, scenario.studentToken, {
    name: `${label} Product ${Date.now()}`,
  }, "product");
  expect(res.status).toBe(201);
  const id = res.body.data.id as string;
  created.products.push(id);
  scenario.productId = id;
  return id;
}

async function addStock(scenario: Scenario, quantity: number) {
  const res = await post(`/api/products/${scenario.productId}/stock-in`, scenario.studentToken, {
    quantity,
    unitCostPaise: 1000,
  }, "stockin");
  expect(res.status).toBe(201);
}

async function addSale(scenario: Scenario, quantity: number): Promise<string> {
  const res = await post(`/api/businesses/${scenario.businessId}/sales`, scenario.studentToken, {
    items: [{ productId: scenario.productId, quantity, unitSellingPricePaise: 2000 }],
    note: `${quantity} unit scenario sale`,
  }, "sale");
  expect(res.status).toBe(201);
  const id = res.body.data.id as string;
  scenario.saleId = id;
  return id;
}

async function addExpense(scenario: Scenario): Promise<string> {
  const res = await post(`/api/businesses/${scenario.businessId}/expenses`, scenario.studentToken, {
    title: `${scenario.businessId} scenario expense`,
    category: "OTHER",
    amountPaise: 500,
  }, "expense");
  expect(res.status).toBe(201);
  const id = res.body.data.id as string;
  scenario.expenseId = id;
  return id;
}

beforeAll(async () => {
  const teacher = await login(findDemoAccount("TEACHER")!.email, findDemoAccount("TEACHER")!.password);
  teacherToken = teacher.token;
  schoolId = teacher.schoolId;

  const teacherRecord = await prisma.user.findFirstOrThrow({
    where: { username: "teacher", role: "TEACHER", schoolId },
    select: { id: true },
  });
  teacherId = teacherRecord.id;

  secondSchool = await createSecondSchool();
  created.secondSchoolId = secondSchool.school.id;
  const teacherB = await login(secondSchool.teacher.email, "teacherB123");
  teacherBToken = teacherB.token;

  const cohortRes = await post("/api/cohorts", teacherToken, { name: `Suspension Cohort ${Date.now()}` }, "cohort");
  expect(cohortRes.status).toBe(201);
  cohortId = cohortRes.body.data.id;
  created.cohorts.push(cohortId);

  const teamRes = await post(`/api/cohorts/${cohortId}/teams`, teacherToken, { name: "Suspension Team" }, "team");
  expect(teamRes.status).toBe(201);
  teamId = teamRes.body.data.id;
  created.teams.push(teamId);

  const pendingTeamRes = await post(`/api/cohorts/${cohortId}/teams`, teacherToken, { name: "Pending Suspension Team" }, "team");
  expect(pendingTeamRes.status).toBe(201);
  pendingTeamId = pendingTeamRes.body.data.id;
  created.teams.push(pendingTeamId);

  const student = await createStudent(teamId, "Suspension Student", `suspstu${Date.now()}`);
  studentToken = student.token;
  studentId = student.id;

  const pendingStudent = await createStudent(pendingTeamId, "Pending Suspension Student", `suspstp${Date.now()}`);
  pendingStudentToken = pendingStudent.token;
  pendingStudentId = pendingStudent.id;

  const bizRes = await post("/api/businesses", studentToken, { teamId, name: `Suspension Biz ${Date.now()}` }, "biz");
  expect(bizRes.status).toBe(201);
  businessId = bizRes.body.data.id;
  created.businesses.push(businessId);
  expect((await post(`/api/businesses/${businessId}/approve`, teacherToken, {}, "approve")).status).toBe(200);

  const pendingBizRes = await post("/api/businesses", pendingStudentToken, { teamId: pendingTeamId, name: `Pending Suspension Biz ${Date.now()}` }, "biz");
  expect(pendingBizRes.status).toBe(201);
  pendingBusinessId = pendingBizRes.body.data.id;
  created.businesses.push(pendingBusinessId);

  const productRes = await post(`/api/businesses/${businessId}/products`, studentToken, { name: `Suspension Product ${Date.now()}` }, "product");
  expect(productRes.status).toBe(201);
  productId = productRes.body.data.id;
  created.products.push(productId);

  expect((await post(`/api/products/${productId}/stock-in`, studentToken, { quantity: 100, unitCostPaise: 1000 }, "stockin")).status).toBe(201);

  const saleRes = await post(`/api/businesses/${businessId}/sales`, studentToken, {
    items: [{ productId, quantity: 10, unitSellingPricePaise: 2000 }],
    note: "Original sale before suspension",
  }, "sale");
  expect(saleRes.status).toBe(201);
  saleId = saleRes.body.data.id;

  const expenseRes = await post(`/api/businesses/${businessId}/expenses`, studentToken, {
    title: "Original expense before suspension",
    category: "OTHER",
    amountPaise: 500,
  }, "expense");
  expect(expenseRes.status).toBe(201);
  expenseId = expenseRes.body.data.id;

  expenseRace = await createScenario("ExpenseRace");

  stockRace = await createScenario("StockRace");
  await addProduct(stockRace, "StockRace");

  saleReverseRace = await createScenario("SaleReverseRace");
  await addProduct(saleReverseRace, "SaleReverseRace");
  await addStock(saleReverseRace, 10);
  await addSale(saleReverseRace, 5);

  expenseReverseRace = await createScenario("ExpenseReverseRace");
  await addExpense(expenseReverseRace);

  approvalRace = await createScenario("ApprovalRace");
  await addProduct(approvalRace, "ApprovalRace");
  await addStock(approvalRace, 10);
  await addSale(approvalRace, 5);
  const approvalRequest = await prisma.reversalRequest.create({
    data: {
      schoolId,
      businessId: approvalRace.businessId,
      saleId: approvalRace.saleId!,
      requestedById: approvalRace.studentId,
      reason: "Teacher-approved reversal race",
      status: "PENDING",
    },
  });
  approvalRace.requestId = approvalRequest.id;

  eventFailure = await createScenario("EventFailure");
  auditFailure = await createScenario("AuditFailure");
});

afterAll(async () => {
  await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS youthbiz_test_fail_business_status_event ON "BusinessStatusEvent"').catch(() => {});
  await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS youthbiz_test_fail_business_status_event()').catch(() => {});
  await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS youthbiz_test_fail_audit_log ON "AuditLog"').catch(() => {});
  await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS youthbiz_test_fail_audit_log()').catch(() => {});
  await prisma.reversalRequest.deleteMany({ where: { businessId: { in: created.businesses } } }).catch(() => {});
  await prisma.auditLog.deleteMany({ where: { actorId: { in: created.users } } }).catch(() => {});
  await prisma.saleItem.deleteMany({ where: { businessId: { in: created.businesses } } }).catch(() => {});
  await prisma.sale.deleteMany({ where: { businessId: { in: created.businesses } } }).catch(() => {});
  await prisma.inventoryMovement.deleteMany({ where: { businessId: { in: created.businesses } } }).catch(() => {});
  await prisma.inventoryBalance.deleteMany({ where: { businessId: { in: created.businesses } } }).catch(() => {});
  await prisma.expense.deleteMany({ where: { businessId: { in: created.businesses } } }).catch(() => {});
  await prisma.product.deleteMany({ where: { id: { in: created.products } } }).catch(() => {});
  await prisma.businessStatusEvent.deleteMany({ where: { businessId: { in: created.businesses } } }).catch(() => {});
  await prisma.business.deleteMany({ where: { id: { in: created.businesses } } }).catch(() => {});
  await prisma.studentInvitation.deleteMany({ where: { id: { in: created.invitations } } }).catch(() => {});
  await prisma.teamMember.deleteMany({ where: { teamId: { in: created.teams } } }).catch(() => {});
  await prisma.team.deleteMany({ where: { id: { in: created.teams } } }).catch(() => {});
  await prisma.cohort.deleteMany({ where: { id: { in: created.cohorts } } }).catch(() => {});
  await prisma.user.deleteMany({ where: { id: { in: created.users } } }).catch(() => {});
  if (created.secondSchoolId) await cleanupSecondSchool(created.secondSchoolId).catch(() => {});
});

describe("business suspension", () => {
  it("enforces teacher, school and business authorization", async () => {
    const student = await post(`/api/teacher/businesses/${businessId}/suspend`, studentToken, { reason: "Student attempt" }, "suspend");
    expect(student.status).toBe(403);

    const otherTeacher = await post(`/api/teacher/businesses/${businessId}/suspend`, teacherBToken, { reason: "Other school" }, "suspend");
    expect(otherTeacher.status).toBe(404);

    const randomId = "00000000-0000-4000-8000-000000000000";
    const missing = await post(`/api/teacher/businesses/${randomId}/suspend`, teacherToken, { reason: "Missing" }, "suspend");
    expect(missing.status).toBe(404);

    const business = await prisma.business.findUnique({ where: { id: businessId } });
    expect(business?.status).toBe("APPROVED");
  });

  it("requires a non-empty suspension reason", async () => {
    const res = await request(app)
      .post(`/api/teacher/businesses/${businessId}/suspend`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", key("suspend"))
      .send({ reason: "   " });
    expect(res.status).toBe(400);

    const business = await prisma.business.findUnique({ where: { id: businessId } });
    expect(business?.status).toBe("APPROVED");
  });

  it("rejects invalid status transitions without changing status or writing audit", async () => {
    const res = await post(`/api/teacher/businesses/${pendingBusinessId}/suspend`, teacherToken, {
      reason: "Attempt to suspend pending business",
    }, "suspend");
    expect(res.status).toBe(409);

    const business = await prisma.business.findUnique({ where: { id: pendingBusinessId } });
    expect(business?.status).toBe("PENDING");

    const events = await prisma.businessStatusEvent.count({ where: { businessId: pendingBusinessId, event: "SUSPENDED" } });
    expect(events).toBe(0);

    const audit = await prisma.auditLog.count({
      where: { schoolId, entityType: "BUSINESS", entityId: pendingBusinessId, action: "SUSPEND" },
    });
    expect(audit).toBe(0);
  });

  it("serializes suspension with a racing financial operation and writes one transition", async () => {
    const suspensionKeys = Array.from({ length: 5 }, () => key("suspend-race"));
    const saleKey = key("race-sale");

    const [saleRes, suspensionResults] = await Promise.all([
      request(app)
        .post(`/api/businesses/${businessId}/sales`)
        .set("Authorization", `Bearer ${studentToken}`)
        .set("Idempotency-Key", saleKey)
        .send({ items: [{ productId, quantity: 10, unitSellingPricePaise: 2000 }], note: "Racing sale" }),
      Promise.all(
        suspensionKeys.map((k) =>
          request(app)
            .post(`/api/teacher/businesses/${businessId}/suspend`)
            .set("Authorization", `Bearer ${teacherToken}`)
            .set("Idempotency-Key", k)
            .send({ reason: "Suspension during financial race" }),
        ),
      ),
    ]);

    expect([201, 403]).toContain(saleRes.status);
    racingSaleSucceeded = saleRes.status === 201;

    const successIndex = suspensionResults.findIndex((r) => r.status === 200);
    expect(successIndex).toBeGreaterThanOrEqual(0);
    expect(suspensionResults.filter((r) => r.status === 409)).toHaveLength(4);

    const business = await prisma.business.findUnique({ where: { id: businessId } });
    expect(business?.status).toBe("SUSPENDED");

    const events = await prisma.businessStatusEvent.findMany({
      where: { businessId, event: "SUSPENDED" },
    });
    expect(events).toHaveLength(1);
    expect(events[0]?.createdById).toBe(teacherId);
    expect(events[0]?.note).toBe("Suspension during financial race");

    const audits = await prisma.auditLog.findMany({
      where: { schoolId, entityType: "BUSINESS", entityId: businessId, action: "SUSPEND" },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]?.actorId).toBe(teacherId);
    expect(audits[0]?.metadata).toMatchObject({
      event: "SUSPENDED",
      businessId,
      previousStatus: "APPROVED",
      newStatus: "SUSPENDED",
      reason: "Suspension during financial race",
    });

    // Replaying the successful idempotency key must not duplicate the transition.
    const replayKey = suspensionKeys[successIndex]!;
    const replay = await request(app)
      .post(`/api/teacher/businesses/${businessId}/suspend`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", replayKey)
      .send({ reason: "Suspension during financial race" });
    expect(replay.status).toBe(200);

    const eventsAfterReplay = await prisma.businessStatusEvent.count({ where: { businessId, event: "SUSPENDED" } });
    expect(eventsAfterReplay).toBe(1);

    // A different key for an already-suspended business is an invalid transition.
    const repeated = await post(`/api/teacher/businesses/${businessId}/suspend`, teacherToken, {
      reason: "Repeated suspension",
    }, "suspend");
    expect(repeated.status).toBe(409);
  });

  it("blocks new financial activity but preserves history and reversal workflow", async () => {
    const sale = await post(`/api/businesses/${businessId}/sales`, studentToken, {
      items: [{ productId, quantity: 1, unitSellingPricePaise: 2000 }],
    }, "sale");
    expect(sale.status).toBe(403);

    const expense = await post(`/api/businesses/${businessId}/expenses`, studentToken, {
      title: "Blocked expense",
      amountPaise: 100,
    }, "expense");
    expect(expense.status).toBe(403);

    const stock = await post(`/api/products/${productId}/stock-in`, studentToken, {
      quantity: 1,
      unitCostPaise: 1000,
    }, "stockin");
    expect(stock.status).toBe(403);

    const sales = await request(app).get(`/api/businesses/${businessId}/sales`).set("Authorization", `Bearer ${studentToken}`);
    expect(sales.status).toBe(200);
    expect(sales.body.data.some((s: { id: string }) => s.id === saleId)).toBe(true);

    const expenses = await request(app).get(`/api/businesses/${businessId}/expenses`).set("Authorization", `Bearer ${studentToken}`);
    expect(expenses.status).toBe(200);
    expect(expenses.body.data.some((e: { id: string }) => e.id === expenseId)).toBe(true);

    const directReverse = await post(`/api/sales/${saleId}/reverse`, studentToken, {}, "reverse");
    expect(directReverse.status).toBe(403);

    const requestRes = await post(`/api/sales/${saleId}/reversal-requests`, studentToken, {
      reason: "Need reversal after suspension",
    }, "request");
    expect(requestRes.status).toBe(201);
    const requestId = requestRes.body.data.id as string;

    const approve = await post(`/api/reversal-requests/${requestId}/approve`, teacherToken, {}, "approve");
    expect(approve.status).toBe(200);
    expect(approve.body.data.status).toBe("EXECUTED");

    const reversedSale = await prisma.sale.findUnique({ where: { id: saleId } });
    expect(reversedSale?.status).toBe("REVERSED");

    const balance = await prisma.inventoryBalance.findUnique({
      where: { productId_businessId_schoolId: { productId, businessId, schoolId } },
    });
    const expectedQuantity = racingSaleSucceeded ? 90 : 100;
    expect(balance?.quantityOnHand).toBe(expectedQuantity);
  });

  it("rejects a financial operation after suspension has taken effect", async () => {
    const sale = await post(`/api/businesses/${businessId}/sales`, studentToken, {
      items: [{ productId, quantity: 1, unitSellingPricePaise: 2000 }],
    }, "sale");
    expect(sale.status).toBe(403);
  });

  it("serializes suspension with expense creation", async () => {
    const [expenseRes, suspendRes] = await Promise.all([
      post(`/api/businesses/${expenseRace.businessId}/expenses`, expenseRace.studentToken, {
        title: "Racing expense",
        amountPaise: 500,
      }, "expense"),
      suspendScenario(expenseRace, "Suspension racing expense"),
    ]);

    expect([201, 403]).toContain(expenseRes.status);
    expect(suspendRes.status).toBe(200);

    const business = await prisma.business.findUnique({ where: { id: expenseRace.businessId } });
    expect(business?.status).toBe("SUSPENDED");

    const expenses = await prisma.expense.findMany({ where: { businessId: expenseRace.businessId } });
    if (expenseRes.status === 201) {
      expect(expenses).toHaveLength(1);
      expect(expenses[0]?.title).toBe("Racing expense");
    } else {
      expect(expenses).toHaveLength(0);
    }

    const afterSuspension = await post(`/api/businesses/${expenseRace.businessId}/expenses`, expenseRace.studentToken, {
      title: "Expense after suspension",
      amountPaise: 500,
    }, "expense");
    expect(afterSuspension.status).toBe(403);
  });

  it("serializes suspension with stock-in", async () => {
    const [stockRes, suspendRes] = await Promise.all([
      post(`/api/products/${stockRace.productId}/stock-in`, stockRace.studentToken, {
        quantity: 10,
        unitCostPaise: 1000,
      }, "stockin"),
      suspendScenario(stockRace, "Suspension racing stock-in"),
    ]);

    expect([201, 403]).toContain(stockRes.status);
    expect(suspendRes.status).toBe(200);

    const business = await prisma.business.findUnique({ where: { id: stockRace.businessId } });
    expect(business?.status).toBe("SUSPENDED");

    const balance = await prisma.inventoryBalance.findUnique({
      where: { productId_businessId_schoolId: { productId: stockRace.productId!, businessId: stockRace.businessId, schoolId } },
    });
    if (stockRes.status === 201) {
      expect(balance?.quantityOnHand).toBe(10);
    } else {
      expect(balance?.quantityOnHand ?? 0).toBe(0);
    }

    const afterSuspension = await post(`/api/products/${stockRace.productId}/stock-in`, stockRace.studentToken, {
      quantity: 1,
      unitCostPaise: 1000,
    }, "stockin");
    expect(afterSuspension.status).toBe(403);
  });

  it("serializes suspension with direct sale reversal", async () => {
    const [reverseRes, suspendRes] = await Promise.all([
      post(`/api/sales/${saleReverseRace.saleId}/reverse`, saleReverseRace.studentToken, {}, "reverse"),
      suspendScenario(saleReverseRace, "Suspension racing sale reversal"),
    ]);

    expect([200, 403]).toContain(reverseRes.status);
    expect(suspendRes.status).toBe(200);

    const business = await prisma.business.findUnique({ where: { id: saleReverseRace.businessId } });
    expect(business?.status).toBe("SUSPENDED");

    const sale = await prisma.sale.findUnique({ where: { id: saleReverseRace.saleId! } });
    const balance = await prisma.inventoryBalance.findUnique({
      where: { productId_businessId_schoolId: { productId: saleReverseRace.productId!, businessId: saleReverseRace.businessId, schoolId } },
    });
    if (reverseRes.status === 200) {
      expect(sale?.status).toBe("REVERSED");
      expect(balance?.quantityOnHand).toBe(10);
    } else {
      expect(sale?.status).toBe("COMPLETED");
      expect(balance?.quantityOnHand).toBe(5);
    }
  });

  it("serializes suspension with direct expense reversal", async () => {
    const [reverseRes, suspendRes] = await Promise.all([
      post(`/api/expenses/${expenseReverseRace.expenseId}/reverse`, expenseReverseRace.studentToken, {}, "reverse"),
      suspendScenario(expenseReverseRace, "Suspension racing expense reversal"),
    ]);

    expect([200, 403]).toContain(reverseRes.status);
    expect(suspendRes.status).toBe(200);

    const business = await prisma.business.findUnique({ where: { id: expenseReverseRace.businessId } });
    expect(business?.status).toBe("SUSPENDED");

    const expense = await prisma.expense.findUnique({ where: { id: expenseReverseRace.expenseId! } });
    if (reverseRes.status === 200) {
      expect(expense?.status).toBe("REVERSED");
      const reversal = await prisma.expense.findFirst({ where: { reversalOfId: expenseReverseRace.expenseId } });
      expect(reversal).not.toBeNull();
    } else {
      expect(expense?.status).toBe("ACTIVE");
    }
  });

  it("allows teacher-approved reversal execution to race with suspension", async () => {
    const [approveRes, suspendRes] = await Promise.all([
      post(`/api/reversal-requests/${approvalRace.requestId}/approve`, teacherToken, {}, "approve"),
      suspendScenario(approvalRace, "Suspension racing approved reversal"),
    ]);

    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe("EXECUTED");
    expect(suspendRes.status).toBe(200);

    const business = await prisma.business.findUnique({ where: { id: approvalRace.businessId } });
    expect(business?.status).toBe("SUSPENDED");

    const sale = await prisma.sale.findUnique({ where: { id: approvalRace.saleId! } });
    expect(sale?.status).toBe("REVERSED");

    const request = await prisma.reversalRequest.findUnique({ where: { id: approvalRace.requestId! } });
    expect(request?.status).toBe("EXECUTED");

    const balance = await prisma.inventoryBalance.findUnique({
      where: { productId_businessId_schoolId: { productId: approvalRace.productId!, businessId: approvalRace.businessId, schoolId } },
    });
    expect(balance?.quantityOnHand).toBe(10);
  });

  it("rolls back suspension when BusinessStatusEvent creation fails", async () => {
    await installBusinessStatusEventFailure(eventFailure.businessId);
    try {
      const res = await suspendScenario(eventFailure, "Forced event failure");
      expect(res.status).toBeGreaterThanOrEqual(500);

      const business = await prisma.business.findUnique({ where: { id: eventFailure.businessId } });
      expect(business?.status).toBe("APPROVED");

      const events = await prisma.businessStatusEvent.count({
        where: { businessId: eventFailure.businessId, event: "SUSPENDED" },
      });
      expect(events).toBe(0);

      const audits = await prisma.auditLog.count({
        where: { schoolId, entityType: "BUSINESS", entityId: eventFailure.businessId, action: "SUSPEND" },
      });
      expect(audits).toBe(0);
    } finally {
      await removeBusinessStatusEventFailure();
    }
  });

  it("rolls back suspension when AuditLog creation fails", async () => {
    await installAuditLogFailure(auditFailure.businessId);
    try {
      const res = await suspendScenario(auditFailure, "Forced audit failure");
      expect(res.status).toBeGreaterThanOrEqual(500);

      const business = await prisma.business.findUnique({ where: { id: auditFailure.businessId } });
      expect(business?.status).toBe("APPROVED");

      const events = await prisma.businessStatusEvent.count({
        where: { businessId: auditFailure.businessId, event: "SUSPENDED" },
      });
      expect(events).toBe(0);

      const audits = await prisma.auditLog.count({
        where: { schoolId, entityType: "BUSINESS", entityId: auditFailure.businessId, action: "SUSPEND" },
      });
      expect(audits).toBe(0);
    } finally {
      await removeAuditLogFailure();
    }
  });
});