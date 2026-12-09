import { randomUUID } from "crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { hashPassword } from "../lib/password.js";
import { createSecondSchool, cleanupSecondSchool, emailFor } from "./helpers.js";

const YEAR = {
  name: "2026-2027 Institutional",
  startDate: "2026-01-01T00:00:00.000Z",
  endDate: "2026-12-31T23:59:59.000Z",
};

const PROGRAM = {
  name: "Green Enterprise Program",
  description: "Institutional readiness program",
  startDate: "2026-02-01T00:00:00.000Z",
  endDate: "2026-11-30T23:59:59.000Z",
  participationRules: "Enrolled students only",
  schoolPolicy: "Synthetic test data only",
  requireGuardianConsent: true,
};

const PLAN = {
  name: "Green Bakes",
  description: "Student bakery",
  productOrService: "Cookies",
  targetCustomers: "Students and staff",
  problemNeed: "Limited healthy snacks",
  valueProposition: "Fresh, affordable snacks",
  estimatedInvestmentPaise: 100000,
  expectedSellingPricePaise: 5000,
  estimatedCostPaise: 40000,
  expectedRevenuePaise: 120000,
  objectives: "Learn entrepreneurship",
  teamResponsibilities: "Bake and sell",
};

describe("Institutional readiness end-to-end", () => {
  const second = { schoolId: "", adminId: "", adminUsername: "", adminToken: "", teacherId: "", teacherToken: "", studentId: "", studentUsername: "", studentToken: "", programId: "", yearId: "", teamId: "", cohortId: "", planId: "", businessId: "" };
  let other: Awaited<ReturnType<typeof createSecondSchool>> | null = null;

  beforeAll(async () => {
    const created = await createSecondSchool();
    second.schoolId = created.school.id;
    second.teacherId = created.teacher.id;

    const adminUsername = "inst-admin-" + Date.now();
    const admin = await prisma.user.create({
      data: {
        schoolId: created.school.id,
        name: "Institutional Admin",
        username: adminUsername,
        email: emailFor(adminUsername),
        passwordHash: hashPassword("admin123"),
        role: "ADMIN",
      },
      select: { id: true, username: true, email: true },
    });
    second.adminId = admin.id;
    second.adminUsername = admin.username;

    const adminLogin = await request(app).post("/api/auth/login").send({ email: admin.email, password: "admin123" });
    expect(adminLogin.status).toBe(200);
    second.adminToken = adminLogin.body.data.token;

    const teacherLogin = await request(app).post("/api/auth/login").send({ email: created.teacher.email, password: "teacherB123" });
    expect(teacherLogin.status).toBe(200);
    second.teacherToken = teacherLogin.body.data.token;

    const yearRes = await request(app)
      .post("/api/admin/academic-years")
      .set("Authorization", `Bearer ${second.adminToken}`)
      .send(YEAR);
    expect(yearRes.status).toBe(201);
    second.yearId = yearRes.body.data.id;

    const activate = await request(app)
      .post(`/api/admin/academic-years/${second.yearId}/activate`)
      .set("Authorization", `Bearer ${second.adminToken}`);
    expect(activate.status).toBe(200);

    const programRes = await request(app)
      .post("/api/admin/programs")
      .set("Authorization", `Bearer ${second.adminToken}`)
      .send({ academicYearId: second.yearId, ...PROGRAM });
    expect(programRes.status).toBe(201);
    second.programId = programRes.body.data.id;

    const statusRes = await request(app)
      .post(`/api/admin/programs/${second.programId}/status`)
      .set("Authorization", `Bearer ${second.adminToken}`)
      .send({ status: "ACTIVE" });
    expect(statusRes.status).toBe(200);

    const assign = await request(app)
      .post(`/api/admin/programs/${second.programId}/assignments`)
      .set("Authorization", `Bearer ${second.adminToken}`)
      .send({ teacherId: second.teacherId });
    expect(assign.status).toBe(201);

    // Create cohort and team for invitation context
    const cohortRes = await request(app)
      .post("/api/cohorts")
      .set("Authorization", `Bearer ${second.teacherToken}`)
      .send({ name: "Institutional Cohort" });
    expect(cohortRes.status).toBe(201);
    second.cohortId = cohortRes.body.data.id;

    const teamRes = await request(app)
      .post(`/api/cohorts/${second.cohortId}/teams`)
      .set("Authorization", `Bearer ${second.teacherToken}`)
      .send({ name: "Institutional Team" });
    expect(teamRes.status).toBe(201);
    second.teamId = teamRes.body.data.id;

    const invite = await request(app)
      .post(`/api/admin/programs/${second.programId}/invitations`)
      .set("Authorization", `Bearer ${second.adminToken}`)
      .send({ cohortId: second.cohortId, teamId: second.teamId, expiresInHours: 72 });
    expect(invite.status).toBe(201);
    const token = invite.body.data.token;
    expect(token).toBeTypeOf("string");

    second.studentUsername = "inst_student_" + Date.now();
    const register = await request(app).post("/api/auth/register-student").send({
      invitationToken: token,
      name: "Institutional Student",
      username: second.studentUsername,
      email: emailFor(second.studentUsername),
      password: "student123",
    });
    expect(register.status).toBe(201);
    second.studentId = register.body.data.user.id;
    second.studentToken = register.body.data.token;

    const consentRes = await request(app)
      .post("/api/consent")
      .set("Authorization", `Bearer ${second.adminToken}`)
      .send({ programId: second.programId, studentId: second.studentId, purpose: "Program participation", policyVersion: "2026.1" });
    expect(consentRes.status).toBe(201);

    const verify = await request(app)
      .post(`/api/consent/${consentRes.body.data.id}/verify`)
      .set("Authorization", `Bearer ${second.adminToken}`)
      .send({ verificationMethod: "GUARDIAN_CALL", verificationEvidence: "Called guardian phone on file" });
    expect(verify.status).toBe(200);

    const planRes = await request(app)
      .post("/api/business-plans")
      .set("Authorization", `Bearer ${second.studentToken}`)
      .send({ programId: second.programId, ...PLAN });
    expect(planRes.status).toBe(201);
    second.planId = planRes.body.data.id;

    const submit = await request(app)
      .post(`/api/business-plans/${second.planId}/submit`)
      .set("Authorization", `Bearer ${second.studentToken}`);
    expect(submit.status).toBe(200);
    expect(submit.body.data.status).toBe("SUBMITTED");

    const changes = await request(app)
      .post(`/api/business-plans/${second.planId}/review`)
      .set("Authorization", `Bearer ${second.teacherToken}`)
      .send({ decision: "REQUEST_CHANGES", feedback: "Add clearer target customers" });
    expect(changes.status).toBe(200);
    expect(changes.body.data.status).toBe("CHANGES_REQUESTED");

    const revise = await request(app)
      .post("/api/business-plans")
      .set("Authorization", `Bearer ${second.studentToken}`)
      .send({ programId: second.programId, ...PLAN, targetCustomers: "Students, staff and families" });
    expect(revise.status).toBe(201);

    const resubmit = await request(app)
      .post(`/api/business-plans/${second.planId}/submit`)
      .set("Authorization", `Bearer ${second.studentToken}`);
    expect(resubmit.status).toBe(200);

    const approve = await request(app)
      .post(`/api/business-plans/${second.planId}/review`)
      .set("Authorization", `Bearer ${second.teacherToken}`)
      .send({ decision: "APPROVE", feedback: "Approved" });
    expect(approve.status).toBe(200);
    expect(approve.body.data.status).toBe("APPROVED");
  }, 60000);

  afterAll(async () => {
    if (other) await cleanupSecondSchool(other.school.id);
    await cleanupSecondSchool(second.schoolId);
  });

  it("does not create financial records during plan approval", async () => {
    const plan = await prisma.businessPlan.findUnique({ where: { id_schoolId: { id: second.planId, schoolId: second.schoolId } } });
    expect(plan?.businessId).toBeNull();
    expect(await prisma.sale.count({ where: { schoolId: second.schoolId } })).toBe(0);
    expect(await prisma.expense.count({ where: { schoolId: second.schoolId } })).toBe(0);
    expect(await prisma.product.count({ where: { schoolId: second.schoolId } })).toBe(0);
  });

  it("registers an approved business through the approved plan and reaches the financial subsystem", async () => {
    const business = await request(app)
      .post("/api/businesses")
      .set("Authorization", `Bearer ${second.studentToken}`)
      .send({ teamId: second.teamId, name: "Green Bakes", description: "Student bakery", businessPlanId: second.planId });
    expect(business.status).toBe(201);
    expect(business.body.data.status).toBe("APPROVED");
    second.businessId = business.body.data.id;

    const linkedPlan = await prisma.businessPlan.findUnique({ where: { id_schoolId: { id: second.planId, schoolId: second.schoolId } } });
    expect(linkedPlan?.businessId).toBe(second.businessId);

    const product = await request(app)
      .post(`/api/businesses/${second.businessId}/products`)
      .set("Authorization", `Bearer ${second.studentToken}`)
      .set("Idempotency-Key", randomUUID())
      .send({ name: "Cookie", unit: "piece" });
    expect(product.status).toBe(201);
    const productId = product.body.data.id;

    const stock = await request(app)
      .post(`/api/products/${productId}/stock-in`)
      .set("Authorization", `Bearer ${second.studentToken}`)
      .set("Idempotency-Key", randomUUID())
      .send({ quantity: 10, unitCostPaise: 2000 });
    expect(stock.status).toBe(201);

    const sale = await request(app)
      .post(`/api/businesses/${second.businessId}/sales`)
      .set("Authorization", `Bearer ${second.studentToken}`)
      .set("Idempotency-Key", randomUUID())
      .send({ items: [{ productId, quantity: 2, unitSellingPricePaise: 500 }] });
    expect(sale.status).toBe(201);
    expect(await prisma.sale.count({ where: { schoolId: second.schoolId } })).toBe(1);
  }, 60000);

  it("rejects overlapping academic years and duplicate active enrollments", async () => {
    const overlap = await request(app)
      .post("/api/admin/academic-years")
      .set("Authorization", `Bearer ${second.adminToken}`)
      .send({
        name: "Overlapping Year",
        startDate: "2026-06-01T00:00:00.000Z",
        endDate: "2027-05-31T23:59:59.000Z",
      });
    expect(overlap.status).toBe(409);

    const duplicate = await request(app)
      .post(`/api/admin/programs/${second.programId}/enrollments`)
      .set("Authorization", `Bearer ${second.adminToken}`)
      .send({ studentId: second.studentId });
    expect(duplicate.status).toBe(409);
  }, 60000);

  it("withdraws consent without deleting historical financial records", async () => {
    const consent = await prisma.guardianConsent.findFirst({
      where: { schoolId: second.schoolId, programId: second.programId, studentId: second.studentId },
      select: { id: true },
    });
    expect(consent).not.toBeNull();

    const withdraw = await request(app)
      .post(`/api/consent/${consent!.id}/withdraw`)
      .set("Authorization", `Bearer ${second.adminToken}`)
      .send({ reason: "Guardian requested withdrawal" });
    expect(withdraw.status).toBe(200);
    expect(withdraw.body.data.status).toBe("WITHDRAWN");
    expect(await prisma.sale.count({ where: { schoolId: second.schoolId } })).toBe(1);
    expect(await prisma.business.count({ where: { id: second.businessId, schoolId: second.schoolId } })).toBe(1);
  }, 60000);

  it("enforces admin, teacher, student and tenant boundaries", async () => {
    const teacherDashboard = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${second.teacherToken}`);
    expect(teacherDashboard.status).toBe(403);

    const studentDashboard = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${second.studentToken}`);
    expect(studentDashboard.status).toBe(403);

    other = await createSecondSchool();
    const otherAdminUsername = "other-admin-" + Date.now();
    const otherAdmin = await prisma.user.create({
      data: {
        schoolId: other.school.id,
        name: "Other Admin",
        username: otherAdminUsername,
        email: emailFor(otherAdminUsername),
        passwordHash: hashPassword("admin123"),
        role: "ADMIN",
      },
      select: { id: true, username: true, email: true },
    });
    const otherLogin = await request(app).post("/api/auth/login").send({ email: otherAdmin.email, password: "admin123" });
    expect(otherLogin.status).toBe(200);

    const crossSchool = await request(app)
      .get(`/api/admin/programs/${second.programId}`)
      .set("Authorization", `Bearer ${otherLogin.body.data.token}`);
    expect(crossSchool.status).toBe(404);

    const dashboard = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${second.adminToken}`);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.students).toBeGreaterThanOrEqual(1);
    expect(dashboard.body.data.teachers).toBeGreaterThanOrEqual(1);
    expect(dashboard.body.data.pendingProposals).toBeGreaterThanOrEqual(0);
  }, 60000);
});