import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { createSecondSchool, cleanupSecondSchool, emailFor } from "./helpers.js";
import { findDemoAccount } from "../lib/demo-accounts.js";

/**
 * Financial governance integration tests.
 *
 * These tests exercise the approved governance rules:
 * - transactional audit logging
 * - same-team reversal authorization for active businesses
 * - suspended-business financial restrictions
 * - teacher-approved reversal requests for suspended businesses
 */

let teacherToken: string;
let teacherBToken: string;
let teacherBId: string;
let schoolId: string;
let secondSchool: Awaited<ReturnType<typeof createSecondSchool>>;

let cohortId: string;
let teamAId: string;
let teamBId: string;
let teamCId: string;
let teamDId: string;

let studentAToken: string;
let studentAId: string;
let studentA2Token: string;
let studentA2Id: string;
let studentBToken: string;
let studentBId: string;
let studentCToken: string;
let studentCId: string;
let studentDToken: string;
let studentDId: string;

let businessAId: string;
let businessBId: string;
let businessCId: string;
let businessDId: string;
let productAId: string;
let productBId: string;
let productDId: string;

let saleAId: string;
let expenseAId: string;
let saleB1Id: string;
let saleB2Id: string;
let saleB3Id: string;
let expenseBId: string;
let saleD1Id: string;
let saleD2Id: string;

let crossSchoolSaleId: string;
let saleB1RequestId: string;
let saleB2RequestId: string;
let saleB3RequestId: string;
let expenseBRequestId: string;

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
    .send({
      invitationToken: inv.body.data.token,
      name,
      username,
      email: emailFor(username),
      password: "governance123",
    });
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

beforeAll(async () => {
  const teacher = await login(findDemoAccount("TEACHER")!.email, findDemoAccount("TEACHER")!.password);
  teacherToken = teacher.token;
  schoolId = teacher.schoolId;

  secondSchool = await createSecondSchool();
  created.secondSchoolId = secondSchool.school.id;
  const teacherB = await login(secondSchool.teacher.email, "teacherB123");
  teacherBToken = teacherB.token;
  teacherBId = secondSchool.teacher.id;

  const cohortRes = await post("/api/cohorts", teacherToken, { name: `Governance Cohort ${Date.now()}` }, "cohort");
  expect(cohortRes.status).toBe(201);
  cohortId = cohortRes.body.data.id;
  created.cohorts.push(cohortId);

  for (const [name, setter] of [
    ["Gov Team A", (id: string) => { teamAId = id; }],
    ["Gov Team B", (id: string) => { teamBId = id; }],
    ["Gov Team C", (id: string) => { teamCId = id; }],
    ["Gov Team D", (id: string) => { teamDId = id; }],
  ] as const) {
    const teamRes = await post(`/api/cohorts/${cohortId}/teams`, teacherToken, { name }, "team");
    expect(teamRes.status).toBe(201);
    created.teams.push(teamRes.body.data.id);
    setter(teamRes.body.data.id);
  }

  const studentA = await createStudent(teamAId, "Governance Student A", `govstua${Date.now()}`);
  studentAToken = studentA.token;
  studentAId = studentA.id;
  const studentA2 = await createStudent(teamAId, "Governance Student A2", `govstua2${Date.now()}`);
  studentA2Token = studentA2.token;
  studentA2Id = studentA2.id;
  const studentB = await createStudent(teamBId, "Governance Student B", `govstub${Date.now()}`);
  studentBToken = studentB.token;
  studentBId = studentB.id;
  const studentC = await createStudent(teamCId, "Governance Student C", `govstuc${Date.now()}`);
  studentCToken = studentC.token;
  studentCId = studentC.id;
  const studentD = await createStudent(teamDId, "Governance Student D", `govstud${Date.now()}`);
  studentDToken = studentD.token;
  studentDId = studentD.id;

  const bizARes = await post("/api/businesses", studentAToken, { teamId: teamAId, name: `Governance Biz A ${Date.now()}` }, "biz");
  expect(bizARes.status).toBe(201);
  businessAId = bizARes.body.data.id;
  created.businesses.push(businessAId);
  expect((await post(`/api/businesses/${businessAId}/approve`, teacherToken, {}, "approve")).status).toBe(200);

  const bizBRes = await post("/api/businesses", studentBToken, { teamId: teamBId, name: `Governance Biz B ${Date.now()}` }, "biz");
  expect(bizBRes.status).toBe(201);
  businessBId = bizBRes.body.data.id;
  created.businesses.push(businessBId);
  expect((await post(`/api/businesses/${businessBId}/approve`, teacherToken, {}, "approve")).status).toBe(200);

  const bizCRes = await post("/api/businesses", studentCToken, { teamId: teamCId, name: `Governance Biz C ${Date.now()}` }, "biz");
  expect(bizCRes.status).toBe(201);
  businessCId = bizCRes.body.data.id;
  created.businesses.push(businessCId);
  expect((await post(`/api/businesses/${businessCId}/reject`, teacherToken, { note: "Rejected for governance audit test" }, "reject")).status).toBe(200);

  const bizDRes = await post("/api/businesses", studentDToken, { teamId: teamDId, name: `Governance Biz D ${Date.now()}` }, "biz");
  expect(bizDRes.status).toBe(201);
  businessDId = bizDRes.body.data.id;
  created.businesses.push(businessDId);
  expect((await post(`/api/businesses/${businessDId}/approve`, teacherToken, {}, "approve")).status).toBe(200);

  const productARes = await post(`/api/businesses/${businessAId}/products`, studentAToken, { name: `Governance Product A ${Date.now()}` }, "product");
  expect(productARes.status).toBe(201);
  productAId = productARes.body.data.id;
  created.products.push(productAId);

  const productBRes = await post(`/api/businesses/${businessBId}/products`, studentBToken, { name: `Governance Product B ${Date.now()}` }, "product");
  expect(productBRes.status).toBe(201);
  productBId = productBRes.body.data.id;
  created.products.push(productBId);

  const productDRes = await post(`/api/businesses/${businessDId}/products`, studentDToken, { name: `Governance Product D ${Date.now()}` }, "product");
  expect(productDRes.status).toBe(201);
  productDId = productDRes.body.data.id;
  created.products.push(productDId);

  expect((await post(`/api/products/${productAId}/stock-in`, studentAToken, { quantity: 100, unitCostPaise: 1000 }, "stockin")).status).toBe(201);
  expect((await post(`/api/products/${productBId}/stock-in`, studentBToken, { quantity: 100, unitCostPaise: 1000 }, "stockin")).status).toBe(201);
  expect((await post(`/api/products/${productDId}/stock-in`, studentDToken, { quantity: 100, unitCostPaise: 1000 }, "stockin")).status).toBe(201);

  const saleARes = await post(`/api/businesses/${businessAId}/sales`, studentAToken, {
    items: [{ productId: productAId, quantity: 10, unitSellingPricePaise: 2000 }],
    note: "Governance sale A",
  }, "sale");
  expect(saleARes.status).toBe(201);
  saleAId = saleARes.body.data.id;

  const expenseARes = await post(`/api/businesses/${businessAId}/expenses`, studentAToken, {
    title: "Governance expense A",
    category: "OTHER",
    amountPaise: 500,
  }, "expense");
  expect(expenseARes.status).toBe(201);
  expenseAId = expenseARes.body.data.id;

  for (const [name, setter] of [
    ["B1", (id: string) => { saleB1Id = id; }],
    ["B2", (id: string) => { saleB2Id = id; }],
    ["B3", (id: string) => { saleB3Id = id; }],
  ] as const) {
    const saleRes = await post(`/api/businesses/${businessBId}/sales`, studentBToken, {
      items: [{ productId: productBId, quantity: 10, unitSellingPricePaise: 2000 }],
      note: `Governance sale ${name}`,
    }, "sale");
    expect(saleRes.status).toBe(201);
    setter(saleRes.body.data.id);
  }

  const expenseBRes = await post(`/api/businesses/${businessBId}/expenses`, studentBToken, {
    title: "Governance expense B",
    category: "OTHER",
    amountPaise: 500,
  }, "expense");
  expect(expenseBRes.status).toBe(201);
  expenseBId = expenseBRes.body.data.id;

  for (const [name, setter] of [
    ["D1", (id: string) => { saleD1Id = id; }],
    ["D2", (id: string) => { saleD2Id = id; }],
  ] as const) {
    const saleRes = await post(`/api/businesses/${businessDId}/sales`, studentDToken, {
      items: [{ productId: productDId, quantity: 10, unitSellingPricePaise: 2000 }],
      note: `Governance sale ${name}`,
    }, "sale");
    expect(saleRes.status).toBe(201);
    setter(saleRes.body.data.id);
  }

  // There is no approved suspension transition endpoint in the existing app.
  // Set the status directly to model an already-suspended business.
  await prisma.business.update({ where: { id: businessBId }, data: { status: "SUSPENDED" } });
  await prisma.business.update({ where: { id: businessDId }, data: { status: "SUSPENDED" } });

  // Build a sale in the second school to verify school isolation on reversal.
  const sc = await prisma.cohort.create({ data: { schoolId: secondSchool.school.id, name: `XS Gov Cohort ${Date.now()}` } });
  const st = await prisma.team.create({ data: { schoolId: secondSchool.school.id, cohortId: sc.id, name: "XS Gov Team" } });
  const sb = await prisma.business.create({ data: { schoolId: secondSchool.school.id, teamId: st.id, name: "XS Gov Biz", status: "APPROVED" } });
  const sp = await prisma.product.create({ data: { schoolId: secondSchool.school.id, businessId: sb.id, name: "XS Gov Product" } });
  await prisma.inventoryBalance.create({
    data: {
      schoolId: secondSchool.school.id,
      businessId: sb.id,
      productId: sp.id,
      quantityOnHand: 9,
      inventoryValuePaise: 9000,
      averageUnitCostPaise: 1000,
    },
  });
  const movement = await prisma.inventoryMovement.create({
    data: {
      schoolId: secondSchool.school.id,
      businessId: sb.id,
      productId: sp.id,
      type: "SALE",
      quantity: 1,
      unitCostPaise: 1000,
      createdById: secondSchool.teacher.id,
    },
  });
  const sale = await prisma.sale.create({
    data: {
      schoolId: secondSchool.school.id,
      businessId: sb.id,
      soldById: secondSchool.teacher.id,
      totalPaise: 2000,
    },
  });
  await prisma.saleItem.create({
    data: {
      schoolId: secondSchool.school.id,
      businessId: sb.id,
      saleId: sale.id,
      productId: sp.id,
      quantity: 1,
      unitSellingPricePaise: 2000,
      unitCostPaise: 1000,
      revenuePaise: 2000,
      cogsPaise: 1000,
      inventoryMovementId: movement.id,
    },
  });
  crossSchoolSaleId = sale.id;
});

afterAll(async () => {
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

describe("financial governance", () => {
  it("writes transactional audit records for business, product, stock-in, sale and expense", async () => {
    const businessAudit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "BUSINESS", entityId: businessBId, action: "APPROVE" },
    });
    expect(businessAudit).not.toBeNull();
    expect(businessAudit?.metadata).toMatchObject({ businessId: businessBId, status: "APPROVED" });

    const rejectedBusinessAudit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "BUSINESS", entityId: businessCId, action: "REJECT" },
    });
    expect(rejectedBusinessAudit).not.toBeNull();

    const productAudit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "PRODUCT", entityId: productAId, action: "CREATE" },
    });
    expect(productAudit).not.toBeNull();

    const stockAudit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "INVENTORY_MOVEMENT", action: "CREATE", metadata: { path: ["productId"], equals: productAId } },
    });
    expect(stockAudit).not.toBeNull();

    const saleAudit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "SALE", entityId: saleAId, action: "CREATE" },
    });
    expect(saleAudit).not.toBeNull();
    expect(saleAudit?.metadata).toMatchObject({ businessId: businessAId });

    const expenseAudit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "EXPENSE", entityId: expenseAId, action: "CREATE" },
    });
    expect(expenseAudit).not.toBeNull();
  });

  it("does not write a success audit when a sale fails", async () => {
    const before = await prisma.auditLog.count({ where: { schoolId, entityType: "SALE", action: "CREATE" } });
    const res = await post(`/api/businesses/${businessAId}/sales`, studentAToken, {
      items: [{ productId: productAId, quantity: 1000, unitSellingPricePaise: 2000 }],
    }, "sale");
    expect(res.status).toBe(400);
    const after = await prisma.auditLog.count({ where: { schoolId, entityType: "SALE", action: "CREATE" } });
    expect(after).toBe(before);
  });

  it("writes product update audit records", async () => {
    const res = await request(app)
      .patch(`/api/products/${productAId}`)
      .set("Authorization", `Bearer ${studentAToken}`)
      .set("Idempotency-Key", key("product"))
      .send({ description: "Updated governance product" });
    expect(res.status).toBe(200);

    const audit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "PRODUCT", entityId: productAId, action: "UPDATE" },
    });
    expect(audit).not.toBeNull();
    expect(audit?.metadata).toMatchObject({ businessId: businessAId, changedFields: ["description"] });
  });

  it("allows a different same-team student to reverse a sale and records the actor", async () => {
    const differentTeam = await post(`/api/sales/${saleAId}/reverse`, studentBToken, {}, "reverse");
    expect(differentTeam.status).toBe(403);

    const res = await post(`/api/sales/${saleAId}/reverse`, studentA2Token, { reversalNote: "Same-team reversal" }, "reverse");
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("REVERSED");

    const sale = await prisma.sale.findUnique({ where: { id: saleAId } });
    expect(sale?.status).toBe("REVERSED");
    expect(sale?.reversedById).toBe(studentA2Id);
    expect(sale?.soldById).toBe(studentAId);

    const audit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "SALE", entityId: saleAId, action: "REVERSE" },
    });
    expect(audit?.actorId).toBe(studentA2Id);
  });

  it("allows a different same-team student to reverse an expense and records the actor", async () => {
    const differentTeam = await post(`/api/expenses/${expenseAId}/reverse`, studentBToken, {}, "reverse");
    expect(differentTeam.status).toBe(403);

    const res = await post(`/api/expenses/${expenseAId}/reverse`, studentA2Token, { reversalNote: "Same-team expense reversal" }, "reverse");
    expect(res.status).toBe(200);
    expect(res.body.data.original.status).toBe("REVERSED");
    expect(res.body.data.reversal.reversalOfId).toBe(expenseAId);
    expect(res.body.data.reversal.createdById).toBe(studentA2Id);

    const audit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "EXPENSE", entityId: expenseAId, action: "REVERSE" },
    });
    expect(audit?.actorId).toBe(studentA2Id);
  });

  it("prevents cross-school reversal", async () => {
    const res = await post(`/api/sales/${crossSchoolSaleId}/reverse`, studentBToken, {}, "reverse");
    expect(res.status).toBe(404);
  });

  it("blocks new sales, expenses and stock-ins for suspended businesses without losing history", async () => {
    const salesBefore = await prisma.auditLog.count({ where: { schoolId, entityType: "SALE", action: "CREATE" } });
    const expensesBefore = await prisma.auditLog.count({ where: { schoolId, entityType: "EXPENSE", action: "CREATE" } });

    const sale = await post(`/api/businesses/${businessBId}/sales`, studentBToken, {
      items: [{ productId: productBId, quantity: 1, unitSellingPricePaise: 2000 }],
    }, "sale");
    expect(sale.status).toBe(403);

    const expense = await post(`/api/businesses/${businessBId}/expenses`, studentBToken, {
      title: "Blocked expense",
      amountPaise: 100,
    }, "expense");
    expect(expense.status).toBe(403);

    const stock = await post(`/api/products/${productBId}/stock-in`, studentBToken, {
      quantity: 1,
      unitCostPaise: 1000,
    }, "stockin");
    expect(stock.status).toBe(403);

    expect(await prisma.auditLog.count({ where: { schoolId, entityType: "SALE", action: "CREATE" } })).toBe(salesBefore);
    expect(await prisma.auditLog.count({ where: { schoolId, entityType: "EXPENSE", action: "CREATE" } })).toBe(expensesBefore);

    const sales = await request(app).get(`/api/businesses/${businessBId}/sales`).set("Authorization", `Bearer ${studentBToken}`);
    expect(sales.status).toBe(200);
    expect(sales.body.data.length).toBe(3);

    const expenses = await request(app).get(`/api/businesses/${businessBId}/expenses`).set("Authorization", `Bearer ${studentBToken}`);
    expect(expenses.status).toBe(200);
    expect(expenses.body.data.length).toBe(1);

    const directSale = await post(`/api/sales/${saleB1Id}/reverse`, studentBToken, {}, "reverse");
    expect(directSale.status).toBe(403);

    const directExpense = await post(`/api/expenses/${expenseBId}/reverse`, studentBToken, {}, "reverse");
    expect(directExpense.status).toBe(403);
  });

  it("requires a reason and does not mutate balances when a reversal request is submitted", async () => {
    const balanceBefore = await prisma.inventoryBalance.findUnique({ where: { productId_businessId_schoolId: { productId: productBId, businessId: businessBId, schoolId } } });
    expect(balanceBefore?.quantityOnHand).toBe(70);

    const missingReason = await post(`/api/sales/${saleB1Id}/reversal-requests`, studentBToken, {}, "request");
    expect(missingReason.status).toBe(400);

    const res = await post(`/api/sales/${saleB1Id}/reversal-requests`, studentBToken, {
      reason: "Pricing error needs correction",
    }, "request");
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe("PENDING");
    expect(res.body.data.requestedById).toBe(studentBId);
    saleB1RequestId = res.body.data.id;

    const balanceAfter = await prisma.inventoryBalance.findUnique({ where: { productId_businessId_schoolId: { productId: productBId, businessId: businessBId, schoolId } } });
    expect(balanceAfter?.quantityOnHand).toBe(balanceBefore?.quantityOnHand);
    expect(balanceAfter?.inventoryValuePaise).toBe(balanceBefore?.inventoryValuePaise);

    const sale = await prisma.sale.findUnique({ where: { id: saleB1Id } });
    expect(sale?.status).toBe("COMPLETED");
  });

  it("executes an approved reversal atomically and records requester, teacher and audit history", async () => {
    const res = await post(`/api/reversal-requests/${saleB1RequestId}/approve`, teacherToken, {}, "approve");
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("EXECUTED");
    expect(res.body.data.requestedBy.id).toBe(studentBId);
    expect(res.body.data.reviewedBy.id).toBeDefined();

    const sale = await prisma.sale.findUnique({ where: { id: saleB1Id } });
    expect(sale?.status).toBe("REVERSED");
    expect(sale?.reversedById).toBeDefined();

    const balance = await prisma.inventoryBalance.findUnique({ where: { productId_businessId_schoolId: { productId: productBId, businessId: businessBId, schoolId } } });
    expect(balance?.quantityOnHand).toBe(80);

    const reversalMovements = await prisma.inventoryMovement.count({
      where: { businessId: businessBId, type: "REVERSAL_IN", note: { contains: saleB1Id } },
    });
    expect(reversalMovements).toBe(1);

    const requestAudit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "REVERSAL_REQUEST", entityId: saleB1RequestId, action: "APPROVE" },
    });
    expect(requestAudit?.actorId).toBeDefined();

    const executionAudit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "REVERSAL_REQUEST", entityId: saleB1RequestId, action: "REVERSE" },
    });
    expect(executionAudit?.metadata).toMatchObject({ status: "EXECUTED" });

    const saleAudit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "SALE", entityId: saleB1Id, action: "REVERSE" },
    });
    expect(saleAudit?.actorId).toBeDefined();
  });

  it("does not allow an already executed request to execute again", async () => {
    const res = await post(`/api/reversal-requests/${saleB1RequestId}/approve`, teacherToken, {}, "approve-again");
    expect(res.status).toBe(409);

    const movements = await prisma.inventoryMovement.count({
      where: { businessId: businessBId, type: "REVERSAL_IN", note: { contains: saleB1Id } },
    });
    expect(movements).toBe(1);
  });

  it("allows a teacher to reject with a reason and prevents later execution", async () => {
    const create = await post(`/api/expenses/${expenseBId}/reversal-requests`, studentBToken, {
      reason: "Expense was entered twice",
    }, "request");
    expect(create.status).toBe(201);
    expenseBRequestId = create.body.data.id;

    const reject = await post(`/api/reversal-requests/${expenseBRequestId}/reject`, teacherToken, {
      reason: "Receipt verified; expense is valid",
    }, "reject");
    expect(reject.status).toBe(200);
    expect(reject.body.data.status).toBe("REJECTED");
    expect(reject.body.data.rejectionReason).toContain("Receipt verified");

    const approve = await post(`/api/reversal-requests/${expenseBRequestId}/approve`, teacherToken, {}, "approve");
    expect(approve.status).toBe(409);

    const expense = await prisma.expense.findUnique({ where: { id: expenseBId } });
    expect(expense?.status).toBe("ACTIVE");

    const audit = await prisma.auditLog.findFirst({
      where: { schoolId, entityType: "REVERSAL_REQUEST", entityId: expenseBRequestId, action: "REJECT" },
    });
    expect(audit?.actorId).toBeDefined();
  });

  it("allows an expense resubmission after rejection without changing the rejected record", async () => {
    const rejectedBefore = await prisma.reversalRequest.findFirst({
      where: { schoolId, expenseId: expenseBId, status: "REJECTED" },
    });
    expect(rejectedBefore).not.toBeNull();

    const resubmit = await post(`/api/expenses/${expenseBId}/reversal-requests`, studentBToken, {
      reason: "Corrected expense reason",
    }, "request");
    expect(resubmit.status).toBe(201);
    expect(resubmit.body.data.id).not.toBe(expenseBRequestId);
    expect(resubmit.body.data.status).toBe("PENDING");

    const rejectedAfter = await prisma.reversalRequest.findFirst({
      where: { schoolId, expenseId: expenseBId, status: "REJECTED" },
    });
    expect(rejectedAfter).toEqual(rejectedBefore);

    const activeCount = await prisma.reversalRequest.count({
      where: { schoolId, expenseId: expenseBId, status: { in: ["PENDING", "APPROVED"] } },
    });
    expect(activeCount).toBe(1);
  });

  it("prevents students and teachers from another school from approving", async () => {
    const create = await post(`/api/sales/${saleB2Id}/reversal-requests`, studentBToken, {
      reason: "Student requests correction",
    }, "request");
    expect(create.status).toBe(201);
    saleB2RequestId = create.body.data.id;

    const studentApprove = await post(`/api/reversal-requests/${saleB2RequestId}/approve`, studentBToken, {}, "approve");
    expect(studentApprove.status).toBe(403);

    const teacherList = await request(app)
      .get("/api/reversal-requests?status=PENDING")
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(teacherList.status).toBe(200);
    expect(teacherList.body.data.some((r: { id: string }) => r.id === saleB2RequestId)).toBe(true);

    const studentList = await request(app)
      .get("/api/reversal-requests?status=PENDING")
      .set("Authorization", `Bearer ${studentBToken}`);
    expect(studentList.status).toBe(200);
    expect(studentList.body.data.some((r: { id: string }) => r.id === saleB2RequestId)).toBe(true);

    const ownDetail = await request(app)
      .get(`/api/reversal-requests/${saleB2RequestId}`)
      .set("Authorization", `Bearer ${studentBToken}`);
    expect(ownDetail.status).toBe(200);

    const otherStudentDetail = await request(app)
      .get(`/api/reversal-requests/${saleB2RequestId}`)
      .set("Authorization", `Bearer ${studentA2Token}`);
    expect(otherStudentDetail.status).toBe(404);

    const otherTeacher = await post(`/api/reversal-requests/${saleB2RequestId}/approve`, teacherBToken, {}, "approve");
    expect(otherTeacher.status).toBe(404);
  });

  it("handles concurrent approvals with exactly one execution", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        post(`/api/reversal-requests/${saleB2RequestId}/approve`, teacherToken, {}, "approve-concurrent"),
      ),
    );

    const successCount = results.filter((r) => r.status === 200).length;
    const conflictCount = results.filter((r) => r.status === 409).length;
    expect(successCount).toBe(1);
    expect(conflictCount).toBe(4);

    const sale = await prisma.sale.findUnique({ where: { id: saleB2Id } });
    expect(sale?.status).toBe("REVERSED");

    const request = await prisma.reversalRequest.findUnique({ where: { id: saleB2RequestId } });
    expect(request?.status).toBe("EXECUTED");

    const movements = await prisma.inventoryMovement.count({
      where: { businessId: businessBId, type: "REVERSAL_IN", note: { contains: saleB2Id } },
    });
    expect(movements).toBe(1);
  });

  it("rolls back approval and leaves the request pending when reversal execution fails", async () => {
    const create = await post(`/api/sales/${saleB3Id}/reversal-requests`, studentBToken, {
      reason: "Needs reversal",
    }, "request");
    expect(create.status).toBe(201);
    saleB3RequestId = create.body.data.id;

    // Simulate a concurrent state change that makes execution fail after the
    // request has been claimed by the approval transaction.
    await prisma.sale.update({ where: { id: saleB3Id }, data: { status: "REVERSED" } });

    const approve = await post(`/api/reversal-requests/${saleB3RequestId}/approve`, teacherToken, {}, "approve");
    expect(approve.status).toBe(409);

    const request = await prisma.reversalRequest.findUnique({ where: { id: saleB3RequestId } });
    expect(request?.status).toBe("PENDING");
    expect(request?.executedAt).toBeNull();

    const movements = await prisma.inventoryMovement.count({
      where: { businessId: businessBId, type: "REVERSAL_IN", note: { contains: saleB3Id } },
    });
    expect(movements).toBe(0);
  });

  it("supports rejection and resubmission while preserving rejected history", async () => {
    const initialKey = key("resub-initial");
    const initialRes = await request(app)
      .post(`/api/sales/${saleD1Id}/reversal-requests`)
      .set("Authorization", `Bearer ${studentDToken}`)
      .set("Idempotency-Key", initialKey)
      .send({ reason: "Initial reversal reason" });
    expect(initialRes.status).toBe(201);
    const initialId = initialRes.body.data.id as string;
    expect(initialRes.body.data.status).toBe("PENDING");

    const replay = await request(app)
      .post(`/api/sales/${saleD1Id}/reversal-requests`)
      .set("Authorization", `Bearer ${studentDToken}`)
      .set("Idempotency-Key", initialKey)
      .send({ reason: "Initial reversal reason" });
    expect(replay.status).toBe(201);
    expect(replay.body.data.id).toBe(initialId);

    const payloadConflict = await request(app)
      .post(`/api/sales/${saleD1Id}/reversal-requests`)
      .set("Authorization", `Bearer ${studentDToken}`)
      .set("Idempotency-Key", initialKey)
      .send({ reason: "Different payload with same key" });
    expect(payloadConflict.status).toBe(409);

    const rejectInitial = await post(`/api/reversal-requests/${initialId}/reject`, teacherToken, {
      reason: "First rejection reason",
    }, "reject");
    expect(rejectInitial.status).toBe(200);
    expect(rejectInitial.body.data.status).toBe("REJECTED");

    const rejectedBefore = await prisma.reversalRequest.findUnique({ where: { id: initialId } });
    expect(rejectedBefore?.status).toBe("REJECTED");
    expect(rejectedBefore?.rejectionReason).toBe("First rejection reason");

    const resubmit = await post(`/api/sales/${saleD1Id}/reversal-requests`, studentDToken, {
      reason: "Corrected reason after first rejection",
    }, "request");
    expect(resubmit.status).toBe(201);
    const resubmitId = resubmit.body.data.id as string;
    expect(resubmitId).not.toBe(initialId);
    expect(resubmit.body.data.status).toBe("PENDING");

    const rejectedAfter = await prisma.reversalRequest.findUnique({ where: { id: initialId } });
    expect(rejectedAfter).toEqual(rejectedBefore);

    const rejectResubmit = await post(`/api/reversal-requests/${resubmitId}/reject`, teacherToken, {
      reason: "Second rejection reason",
    }, "reject");
    expect(rejectResubmit.status).toBe(200);

    const third = await post(`/api/sales/${saleD1Id}/reversal-requests`, studentDToken, {
      reason: "Third corrected reason",
    }, "request");
    expect(third.status).toBe(201);
    const thirdId = third.body.data.id as string;

    const rejectedHistory = await prisma.reversalRequest.findMany({
      where: { schoolId, saleId: saleD1Id, status: "REJECTED" },
      orderBy: { requestedAt: "asc" },
    });
    expect(rejectedHistory).toHaveLength(2);
    expect(rejectedHistory.map((r) => r.reason)).toEqual([
      "Initial reversal reason",
      "Corrected reason after first rejection",
    ]);

    const activeCount = await prisma.reversalRequest.count({
      where: { schoolId, saleId: saleD1Id, status: { in: ["PENDING", "APPROVED"] } },
    });
    expect(activeCount).toBe(1);

    const teacherHistory = await request(app)
      .get("/api/reversal-requests")
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(teacherHistory.status).toBe(200);
    const saleD1History = teacherHistory.body.data.filter(
      (r: { sale: { id: string } | null }) => r.sale?.id === saleD1Id,
    );
    expect(saleD1History).toHaveLength(3);
    expect(saleD1History.some((r: { status: string }) => r.status === "REJECTED")).toBe(true);
    expect(saleD1History.some((r: { status: string }) => r.status === "PENDING")).toBe(true);

    const approve = await post(`/api/reversal-requests/${thirdId}/approve`, teacherToken, {}, "approve");
    expect(approve.status).toBe(200);
    expect(approve.body.data.status).toBe("EXECUTED");

    const afterExecution = await post(`/api/sales/${saleD1Id}/reversal-requests`, studentDToken, {
      reason: "Too late after execution",
    }, "request");
    expect(afterExecution.status).toBe(409);

    const rejectedStillThere = await prisma.reversalRequest.findMany({
      where: { schoolId, saleId: saleD1Id, status: "REJECTED" },
    });
    expect(rejectedStillThere).toHaveLength(2);
  });

  it("concurrent submissions with different keys create one active request", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        post(`/api/sales/${saleD2Id}/reversal-requests`, studentDToken, {
          reason: "Concurrent submission",
        }, "request-concurrent"),
      ),
    );

    const createdCount = results.filter((r) => r.status === 201).length;
    const conflictCount = results.filter((r) => r.status === 409).length;
    expect(createdCount).toBe(1);
    expect(conflictCount).toBe(4);

    const active = await prisma.reversalRequest.findMany({
      where: { schoolId, saleId: saleD2Id, status: { in: ["PENDING", "APPROVED"] } },
    });
    expect(active).toHaveLength(1);

    const all = await prisma.reversalRequest.findMany({ where: { schoolId, saleId: saleD2Id } });
    expect(all).toHaveLength(1);
  });

  it("keeps team and school authorization intact for resubmission attempts", async () => {
    const differentTeam = await post(`/api/sales/${saleD2Id}/reversal-requests`, studentBToken, {
      reason: "Different team attempt",
    }, "request");
    expect(differentTeam.status).toBe(403);

    const crossSchool = await post(`/api/sales/${crossSchoolSaleId}/reversal-requests`, studentBToken, {
      reason: "Cross-school attempt",
    }, "request");
    expect(crossSchool.status).toBe(404);
  });

  it("exposes school-scoped audit history only to authorized teachers", async () => {
    const teacherRes = await request(app)
      .get(`/api/teacher/businesses/${businessBId}/audit-logs`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(teacherRes.status).toBe(200);
    expect(teacherRes.body.data.some((log: { entityId: string; action: string }) => log.entityId === saleB1Id && log.action === "REVERSE")).toBe(true);

    const otherTeacher = await request(app)
      .get(`/api/teacher/businesses/${businessBId}/audit-logs`)
      .set("Authorization", `Bearer ${teacherBToken}`);
    expect(otherTeacher.status).toBe(404);

    const student = await request(app)
      .get(`/api/teacher/businesses/${businessBId}/audit-logs`)
      .set("Authorization", `Bearer ${studentBToken}`);
    expect(student.status).toBe(403);
  });
});