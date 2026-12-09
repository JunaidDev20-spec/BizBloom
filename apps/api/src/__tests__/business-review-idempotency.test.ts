import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { createSecondSchool, cleanupSecondSchool, emailFor } from "./helpers.js";

interface PendingScenario {
  businessId: string;
  studentToken: string;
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

async function createPendingBusiness(label: string): Promise<PendingScenario> {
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
      password: "review123",
    });
  expect(regRes.status).toBe(201);
  const studentToken = regRes.body.data.token as string;

  const bizRes = await post("/api/businesses", studentToken, { teamId, name: `${label} Business ${Date.now()}` }, "biz");
  expect(bizRes.status).toBe(201);
  const businessId = bizRes.body.data.id as string;
  expect(bizRes.body.data.status).toBe("PENDING");

  return { businessId, studentToken };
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

  const cohort = await post("/api/cohorts", teacherToken, { name: `Business Review Cohort ${Date.now()}` }, "cohort");
  expect(cohort.status).toBe(201);
  cohortId = cohort.body.data.id;
});

afterAll(async () => {
  if (secondSchoolId) await cleanupSecondSchool(secondSchoolId).catch(() => {});
});

describe("business approval and rejection idempotency", () => {
  it("replays approval and rejects payload conflicts", async () => {
    const scenario = await createPendingBusiness("ApprovalReplay");
    const idempotencyKey = key("approve");

    const first = await request(app)
      .post(`/api/businesses/${scenario.businessId}/approve`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send({ note: "Approved" });
    expect(first.status).toBe(200);

    const second = await request(app)
      .post(`/api/businesses/${scenario.businessId}/approve`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send({ note: "Approved" });
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);

    const business = await prisma.business.findUniqueOrThrow({ where: { id: scenario.businessId } });
    expect(business.status).toBe("APPROVED");
    const events = await prisma.businessStatusEvent.count({ where: { businessId: scenario.businessId, event: "APPROVED" } });
    expect(events).toBe(1);
    const audits = await prisma.auditLog.count({
      where: { schoolId: secondSchoolId, entityType: "BUSINESS", entityId: scenario.businessId, action: "APPROVE" },
    });
    expect(audits).toBe(1);

    const conflict = await request(app)
      .post(`/api/businesses/${scenario.businessId}/approve`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send({ note: "Different note" });
    expect(conflict.status).toBe(409);
  });

  it("replays rejection and rejects payload conflicts", async () => {
    const scenario = await createPendingBusiness("RejectionReplay");
    const idempotencyKey = key("reject");

    const first = await request(app)
      .post(`/api/businesses/${scenario.businessId}/reject`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send({ note: "Rejected" });
    expect(first.status).toBe(200);

    const second = await request(app)
      .post(`/api/businesses/${scenario.businessId}/reject`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send({ note: "Rejected" });
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);

    const business = await prisma.business.findUniqueOrThrow({ where: { id: scenario.businessId } });
    expect(business.status).toBe("REJECTED");
    const events = await prisma.businessStatusEvent.count({ where: { businessId: scenario.businessId, event: "REJECTED" } });
    expect(events).toBe(1);
    const audits = await prisma.auditLog.count({
      where: { schoolId: secondSchoolId, entityType: "BUSINESS", entityId: scenario.businessId, action: "REJECT" },
    });
    expect(audits).toBe(1);

    const conflict = await request(app)
      .post(`/api/businesses/${scenario.businessId}/reject`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", idempotencyKey)
      .send({ note: "Different note" });
    expect(conflict.status).toBe(409);
  });

  it("does not replay a key across businesses", async () => {
    const first = await createPendingBusiness("CrossBusinessA");
    const second = await createPendingBusiness("CrossBusinessB");
    const sharedKey = key("cross-business");

    const firstApprove = await request(app)
      .post(`/api/businesses/${first.businessId}/approve`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", sharedKey)
      .send({});
    expect(firstApprove.status).toBe(200);

    const secondApprove = await request(app)
      .post(`/api/businesses/${second.businessId}/approve`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", sharedKey)
      .send({});
    expect(secondApprove.status).toBe(409);

    const firstBusiness = await prisma.business.findUniqueOrThrow({ where: { id: first.businessId } });
    const secondBusiness = await prisma.business.findUniqueOrThrow({ where: { id: second.businessId } });
    expect(firstBusiness.status).toBe("APPROVED");
    expect(secondBusiness.status).toBe("PENDING");
  });

  it("serializes concurrent approve and reject attempts", async () => {
    const scenario = await createPendingBusiness("ConcurrentReview");

    const results = await Promise.all([
      request(app).post(`/api/businesses/${scenario.businessId}/approve`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", key("race-approve")).send({ note: "Approve race" }),
      request(app).post(`/api/businesses/${scenario.businessId}/reject`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", key("race-reject")).send({ note: "Reject race" }),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);

    const business = await prisma.business.findUniqueOrThrow({ where: { id: scenario.businessId } });
    expect(["APPROVED", "REJECTED"]).toContain(business.status);

    const events = await prisma.businessStatusEvent.count({
      where: {
        businessId: scenario.businessId,
        event: { in: ["APPROVED", "REJECTED"] },
      },
    });
    expect(events).toBe(1);

    const audits = await prisma.auditLog.count({
      where: {
        schoolId: secondSchoolId,
        entityType: "BUSINESS",
        entityId: scenario.businessId,
        action: { in: ["APPROVE", "REJECT"] },
      },
    });
    expect(audits).toBe(1);
  });

  it("serializes concurrent identical approvals", async () => {
    const scenario = await createPendingBusiness("ConcurrentApproval");
    const idempotencyKey = key("concurrent-approve");

    const results = await Promise.all([
      request(app).post(`/api/businesses/${scenario.businessId}/approve`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", idempotencyKey).send({ note: "Same approval" }),
      request(app).post(`/api/businesses/${scenario.businessId}/approve`).set("Authorization", `Bearer ${teacherToken}`).set("Idempotency-Key", idempotencyKey).send({ note: "Same approval" }),
    ]);

    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(results[0]!.body).toEqual(results[1]!.body);
    const events = await prisma.businessStatusEvent.count({ where: { businessId: scenario.businessId, event: "APPROVED" } });
    expect(events).toBe(1);
    const audits = await prisma.auditLog.count({
      where: { schoolId: secondSchoolId, entityType: "BUSINESS", entityId: scenario.businessId, action: "APPROVE" },
    });
    expect(audits).toBe(1);
  });

  it("does not duplicate events when a different key is used after completion", async () => {
    const scenario = await createPendingBusiness("DifferentKeyAfterCompletion");

    const first = await request(app)
      .post(`/api/businesses/${scenario.businessId}/approve`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", key("first-approve"))
      .send({ note: "First approval" });
    expect(first.status).toBe(200);

    const second = await request(app)
      .post(`/api/businesses/${scenario.businessId}/approve`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .set("Idempotency-Key", key("second-approve"))
      .send({ note: "Second approval" });
    expect(second.status).toBe(409);

    const events = await prisma.businessStatusEvent.count({ where: { businessId: scenario.businessId, event: "APPROVED" } });
    expect(events).toBe(1);
    const audits = await prisma.auditLog.count({
      where: { schoolId: secondSchoolId, entityType: "BUSINESS", entityId: scenario.businessId, action: "APPROVE" },
    });
    expect(audits).toBe(1);
  });
});