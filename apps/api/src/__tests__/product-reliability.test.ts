import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { createSecondSchool, cleanupSecondSchool, emailFor } from "./helpers.js";

interface Scenario {
  businessId: string;
  studentToken: string;
  studentId: string;
}

let secondSchoolId: string;
let teacherToken: string;
let cohortId: string;

function key(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function post(path: string, token: string, body: object | string | undefined, prefix = "req") {
  return request(app)
    .post(path)
    .set("Authorization", `Bearer ${token}`)
    .set("Idempotency-Key", key(prefix))
    .send(body);
}

async function createApprovedBusiness(label: string): Promise<Scenario> {
  const teamRes = await post(`/api/cohorts/${cohortId}/teams`, teacherToken, { name: `${label} Team ${Date.now()}` }, "team");
  expect(teamRes.status).toBe(201);
  const teamId = teamRes.body.data.id as string;

  const invRes = await post(`/api/cohorts/${cohortId}/invitations`, teacherToken, { teamId, expiresInHours: 72 }, "inv");
  expect(invRes.status).toBe(201);

  const regRes = await request(app)
    .post("/api/auth/register-student")
    .set("Idempotency-Key", key("reg"))
    .send({
      invitationToken: invRes.body.data.token,
      name: `${label} Student`,
      username: `${label.replace(/[^a-z0-9]/gi, "").toLowerCase()}${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
      email: emailFor(`${label.replace(/[^a-z0-9]/gi, "").toLowerCase()}${Date.now()}${Math.random().toString(36).slice(2, 6)}`),
      password: "product123",
    });
  expect(regRes.status).toBe(201);
  const studentToken = regRes.body.data.token as string;
  const studentId = regRes.body.data.user.id as string;

  const bizRes = await post("/api/businesses", studentToken, { teamId, name: `${label} Business ${Date.now()}` }, "biz");
  expect(bizRes.status).toBe(201);
  const businessId = bizRes.body.data.id as string;

  const approve = await post(`/api/businesses/${businessId}/approve`, teacherToken, { note: "Approved for product reliability test" }, "approve");
  expect(approve.status).toBe(200);

  return { businessId, studentToken, studentId };
}

async function createProduct(scenario: Scenario, name: string, sku?: string): Promise<string> {
  const res = await post(`/api/businesses/${scenario.businessId}/products`, scenario.studentToken, {
    name,
    ...(sku ? { sku } : {}),
  }, "product");
  expect(res.status).toBe(201);
  return res.body.data.id as string;
}

async function suspendBusiness(businessId: string, reason: string) {
  return request(app)
    .post(`/api/teacher/businesses/${businessId}/suspend`)
    .set("Authorization", `Bearer ${teacherToken}`)
    .set("Idempotency-Key", key("suspend"))
    .send({ reason });
}

beforeAll(async () => {
  const second = await createSecondSchool();
  secondSchoolId = second.school.id;

  const login = await request(app).post("/api/auth/login").send({
    email: second.teacher.email,
    password: "teacherB123",
  });
  expect(login.status).toBe(200);
  teacherToken = login.body.data.token;

  const cohort = await post("/api/cohorts", teacherToken, { name: `Product Reliability Cohort ${Date.now()}` }, "cohort");
  expect(cohort.status).toBe(201);
  cohortId = cohort.body.data.id;
});

afterAll(async () => {
  if (secondSchoolId) await cleanupSecondSchool(secondSchoolId).catch(() => {});
});

describe("product mutation idempotency", () => {
  it("replays product creation and rejects payload conflicts", async () => {
    const scenario = await createApprovedBusiness("ProductCreateIdem");
    const idempotencyKey = key("product-create");
    const payload = { name: `Create Replay ${Date.now()}`, unit: "piece" };

    const first = await request(app)
      .post(`/api/businesses/${scenario.businessId}/products`)
      .set("Authorization", `Bearer ${scenario.studentToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);
    expect(first.status).toBe(201);

    const countBefore = await prisma.product.count({ where: { businessId: scenario.businessId } });
    const second = await request(app)
      .post(`/api/businesses/${scenario.businessId}/products`)
      .set("Authorization", `Bearer ${scenario.studentToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);
    expect(second.status).toBe(201);
    expect(second.body).toEqual(first.body);
    const countAfter = await prisma.product.count({ where: { businessId: scenario.businessId } });
    expect(countAfter).toBe(countBefore);

    const conflict = await request(app)
      .post(`/api/businesses/${scenario.businessId}/products`)
      .set("Authorization", `Bearer ${scenario.studentToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send({ name: `${payload.name} changed`, unit: "box" });
    expect(conflict.status).toBe(409);

    const record = await prisma.idempotencyKey.findFirst({ where: { key: idempotencyKey, operation: "PRODUCT_CREATE" } });
    expect(record?.status).toBe("COMPLETED");
  });

  it("replays product updates and records one audit entry", async () => {
    const scenario = await createApprovedBusiness("ProductUpdateIdem");
    const productId = await createProduct(scenario, `Update Original ${Date.now()}`);
    const idempotencyKey = key("product-update");
    const payload = { name: `Update Replay ${Date.now()}`, description: "Updated in idempotency test" };

    const first = await request(app)
      .patch(`/api/products/${productId}`)
      .set("Authorization", `Bearer ${scenario.studentToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);
    expect(first.status).toBe(200);

    const second = await request(app)
      .patch(`/api/products/${productId}`)
      .set("Authorization", `Bearer ${scenario.studentToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);

    const product = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
    expect(product.name).toBe(payload.name);
    expect(product.description).toBe(payload.description);

    const auditCount = await prisma.auditLog.count({
      where: { schoolId: secondSchoolId, entityType: "PRODUCT", entityId: productId, action: "UPDATE" },
    });
    expect(auditCount).toBe(1);

    const conflict = await request(app)
      .patch(`/api/products/${productId}`)
      .set("Authorization", `Bearer ${scenario.studentToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send({ description: "Different payload" });
    expect(conflict.status).toBe(409);
  });

  it("does not replay a key across products or businesses", async () => {
    const firstScenario = await createApprovedBusiness("CrossTargetA");
    const firstProduct = await createProduct(firstScenario, `Cross Product A ${Date.now()}`);

    const secondCohortRes = await post("/api/cohorts", teacherToken, { name: `Cross Target Cohort ${Date.now()}` }, "cohort");
    expect(secondCohortRes.status).toBe(201);
    const secondCohortId = secondCohortRes.body.data.id as string;

    const secondTeamRes = await post(`/api/cohorts/${secondCohortId}/teams`, teacherToken, { name: `Cross Target Team ${Date.now()}` }, "team");
    expect(secondTeamRes.status).toBe(201);
    const secondTeamId = secondTeamRes.body.data.id as string;

    await prisma.teamMember.create({
      data: {
        schoolId: secondSchoolId,
        cohortId: secondCohortId,
        teamId: secondTeamId,
        userId: firstScenario.studentId,
      },
    });

    const secondBusinessRes = await post("/api/businesses", firstScenario.studentToken, {
      teamId: secondTeamId,
      name: `Cross Target Business ${Date.now()}`,
    }, "biz");
    expect(secondBusinessRes.status).toBe(201);
    const secondBusinessId = secondBusinessRes.body.data.id as string;
    const approveSecond = await post(`/api/businesses/${secondBusinessId}/approve`, teacherToken, { note: "Approved for cross-target test" }, "approve");
    expect(approveSecond.status).toBe(200);

    const secondProduct = await createProduct({
      businessId: secondBusinessId,
      studentToken: firstScenario.studentToken,
      studentId: firstScenario.studentId,
    }, `Cross Product B ${Date.now()}`);

    const sharedKey = key("cross-product");
    const firstUpdate = await request(app)
      .patch(`/api/products/${firstProduct}`)
      .set("Authorization", `Bearer ${firstScenario.studentToken}`)
      .set("Idempotency-Key", sharedKey)
      .send({ description: "Shared update" });
    expect(firstUpdate.status).toBe(200);

    const secondUpdate = await request(app)
      .patch(`/api/products/${secondProduct}`)
      .set("Authorization", `Bearer ${firstScenario.studentToken}`)
      .set("Idempotency-Key", sharedKey)
      .send({ description: "Shared update" });
    expect(secondUpdate.status).toBe(409);

    const untouched = await prisma.product.findUniqueOrThrow({ where: { id: secondProduct } });
    expect(untouched.description).toBeNull();

    const crossBusinessKey = key("cross-business-create");
    const payload = { name: `Cross Business Product ${Date.now()}`, unit: "piece" };
    const firstCreate = await request(app)
      .post(`/api/businesses/${firstScenario.businessId}/products`)
      .set("Authorization", `Bearer ${firstScenario.studentToken}`)
      .set("Idempotency-Key", crossBusinessKey)
      .send(payload);
    expect(firstCreate.status).toBe(201);

    const secondCreate = await request(app)
      .post(`/api/businesses/${secondBusinessId}/products`)
      .set("Authorization", `Bearer ${firstScenario.studentToken}`)
      .set("Idempotency-Key", crossBusinessKey)
      .send(payload);
    expect(secondCreate.status).toBe(409);
  });

  it("serializes concurrent identical product creations", async () => {
    const scenario = await createApprovedBusiness("ConcurrentProductCreate");
    const idempotencyKey = key("concurrent-create");
    const payload = { name: `Concurrent Product ${Date.now()}`, unit: "piece" };

    const results = await Promise.all([
      request(app).post(`/api/businesses/${scenario.businessId}/products`).set("Authorization", `Bearer ${scenario.studentToken}`).set("Idempotency-Key", idempotencyKey).send(payload),
      request(app).post(`/api/businesses/${scenario.businessId}/products`).set("Authorization", `Bearer ${scenario.studentToken}`).set("Idempotency-Key", idempotencyKey).send(payload),
    ]);

    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(results[0]!.body).toEqual(results[1]!.body);
    const count = await prisma.product.count({ where: { businessId: scenario.businessId, name: payload.name } });
    expect(count).toBe(1);
  });

  it("allows retry after a failed product update rolls back", async () => {
    const scenario = await createApprovedBusiness("FailedProductUpdate");
    const duplicateSku = `dup-${Date.now()}`;
    const firstProduct = await createProduct(scenario, `SKU Holder ${Date.now()}`, duplicateSku);
    const secondProduct = await createProduct(scenario, `SKU Target ${Date.now()}`);
    const idempotencyKey = key("failed-update");

    const failed = await request(app)
      .patch(`/api/products/${secondProduct}`)
      .set("Authorization", `Bearer ${scenario.studentToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send({ sku: duplicateSku });
    expect(failed.status).toBe(409);

    const failedRecord = await prisma.idempotencyKey.findFirst({ where: { key: idempotencyKey, operation: "PRODUCT_UPDATE" } });
    expect(failedRecord).toBeNull();

    const retry = await request(app)
      .patch(`/api/products/${secondProduct}`)
      .set("Authorization", `Bearer ${scenario.studentToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send({ sku: `unique-${Date.now()}` });
    expect(retry.status).toBe(200);

    const first = await prisma.product.findUniqueOrThrow({ where: { id: firstProduct } });
    const second = await prisma.product.findUniqueOrThrow({ where: { id: secondProduct } });
    expect(first.sku).toBe(duplicateSku);
    expect(second.sku).not.toBe(duplicateSku);

    const completedRecord = await prisma.idempotencyKey.findFirst({ where: { key: idempotencyKey, operation: "PRODUCT_UPDATE" } });
    expect(completedRecord?.status).toBe("COMPLETED");
  });
});

describe("product mutations and business suspension", () => {
  it("serializes product creation with suspension", async () => {
    const scenario = await createApprovedBusiness("ProductCreateRace");
    const idempotencyKey = key("create-race");
    const payload = { name: `Create Race Product ${Date.now()}`, unit: "piece" };

    const [createRes, suspendRes] = await Promise.all([
      request(app).post(`/api/businesses/${scenario.businessId}/products`).set("Authorization", `Bearer ${scenario.studentToken}`).set("Idempotency-Key", idempotencyKey).send(payload),
      suspendBusiness(scenario.businessId, "Suspension racing product creation"),
    ]);

    expect([201, 403]).toContain(createRes.status);
    expect(suspendRes.status).toBe(200);

    const business = await prisma.business.findUniqueOrThrow({ where: { id: scenario.businessId } });
    expect(business.status).toBe("SUSPENDED");

    const products = await prisma.product.findMany({ where: { businessId: scenario.businessId, name: payload.name } });
    if (createRes.status === 201) {
      expect(products).toHaveLength(1);
    } else {
      expect(products).toHaveLength(0);
    }

    const afterSuspension = await post(`/api/businesses/${scenario.businessId}/products`, scenario.studentToken, {
      name: `After Suspension ${Date.now()}`,
    }, "after-suspend");
    expect(afterSuspension.status).toBe(403);

    const readProducts = await request(app).get(`/api/businesses/${scenario.businessId}/products`).set("Authorization", `Bearer ${scenario.studentToken}`);
    expect(readProducts.status).toBe(200);
    if (createRes.status === 201) {
      expect(readProducts.body.data.some((p: { id: string }) => p.id === createRes.body.data.id)).toBe(true);
    }
  });

  it("serializes product updates with suspension", async () => {
    const scenario = await createApprovedBusiness("ProductUpdateRace");
    const productId = await createProduct(scenario, `Update Race Original ${Date.now()}`);
    const idempotencyKey = key("update-race");

    const [updateRes, suspendRes] = await Promise.all([
      request(app).patch(`/api/products/${productId}`).set("Authorization", `Bearer ${scenario.studentToken}`).set("Idempotency-Key", idempotencyKey).send({ name: "Update Race Changed" }),
      suspendBusiness(scenario.businessId, "Suspension racing product update"),
    ]);

    expect([200, 403]).toContain(updateRes.status);
    expect(suspendRes.status).toBe(200);

    const product = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
    if (updateRes.status === 200) {
      expect(product.name).toBe("Update Race Changed");
    } else {
      expect(product.name).not.toBe("Update Race Changed");
    }

    const afterSuspension = await request(app).patch(`/api/products/${productId}`).set("Authorization", `Bearer ${scenario.studentToken}`).set("Idempotency-Key", key("after-suspend")).send({ name: "After Suspension Update" });
    expect(afterSuspension.status).toBe(403);

    const readProduct = await request(app).get(`/api/products/${productId}`).set("Authorization", `Bearer ${scenario.studentToken}`);
    expect(readProduct.status).toBe(200);
  });

  it("serializes activation and deactivation with suspension", async () => {
    const scenario = await createApprovedBusiness("ProductActivationRace");
    const productId = await createProduct(scenario, `Activation Race ${Date.now()}`);
    const idempotencyKey = key("activation-race");

    const [updateRes, suspendRes] = await Promise.all([
      request(app).patch(`/api/products/${productId}`).set("Authorization", `Bearer ${scenario.studentToken}`).set("Idempotency-Key", idempotencyKey).send({ isActive: false }),
      suspendBusiness(scenario.businessId, "Suspension racing product deactivation"),
    ]);

    expect([200, 403]).toContain(updateRes.status);
    expect(suspendRes.status).toBe(200);

    const product = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
    if (updateRes.status === 200) {
      expect(product.isActive).toBe(false);
    } else {
      expect(product.isActive).toBe(true);
    }

    const afterSuspension = await request(app).patch(`/api/products/${productId}`).set("Authorization", `Bearer ${scenario.studentToken}`).set("Idempotency-Key", key("after-suspend-activate")).send({ isActive: true });
    expect(afterSuspension.status).toBe(403);

    const readProduct = await request(app).get(`/api/products/${productId}`).set("Authorization", `Bearer ${scenario.studentToken}`);
    expect(readProduct.status).toBe(200);
  });
});