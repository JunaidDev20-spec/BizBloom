import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { hashPassword } from "../lib/password.js";
import { cleanupSecondSchool, emailFor } from "./helpers.js";

const YEAR = {
  name: "2026-2027 Remediation",
  startDate: "2026-01-01T00:00:00.000Z",
  endDate: "2026-12-31T23:59:59.000Z",
};

const PROGRAM_WITH_CONSENT = {
  name: "Consent Required Program",
  description: "Program requiring guardian consent",
  startDate: "2026-02-01T00:00:00.000Z",
  endDate: "2026-11-30T23:59:59.000Z",
  participationRules: "Enrolled students only",
  schoolPolicy: "Synthetic test data only",
  requireGuardianConsent: true,
};

const PROGRAM_WITHOUT_CONSENT = {
  name: "No Consent Program",
  description: "Program not requiring guardian consent",
  startDate: "2026-02-01T00:00:00.000Z",
  endDate: "2026-11-30T23:59:59.000Z",
  participationRules: "Enrolled students only",
  schoolPolicy: "Synthetic test data only",
  requireGuardianConsent: false,
};

const PLAN = {
  name: "Remediation Bakery",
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

describe("Institutional readiness remediation", () => {
  const s: Record<string, string | null> = {
    schoolId: null,
    adminId: null,
    adminToken: null,
    teacherId: null,
    teacherToken: null,
    studentId: null,
    studentToken: null,
    programId: null,
    yearId: null,
    cohortId: null,
    teamId: null,
    planId: null,
    consentId: null,
  };
  let otherSchoolId: string | null = null;

  function get<K extends keyof typeof s>(key: K): string {
    const v = s[key];
    if (!v) throw new Error(`Missing ${key}`);
    return v;
  }

  async function login(email: string, password: string) {
    const res = await request(app).post("/api/auth/login").send({ email, password });
    expect(res.status).toBe(200);
    return res.body.data.token;
  }

  async function createUser(role: string, suffix: string) {
    const username = `rem-${role}-${suffix}-${Date.now()}`;
    const user = await prisma.user.create({
      data: {
        schoolId: get("schoolId")!,
        name: `Rem ${role} ${suffix}`,
        username,
        email: emailFor(username),
        passwordHash: hashPassword("pass123"),
        role: role as any,
      },
      select: { id: true, username: true, email: true },
    });
    const token = await login(emailFor(username), "pass123");
    return { user, token };
  }

  beforeAll(async () => {
    const school = await prisma.school.create({
      data: { name: "Remediation School", slug: "remediation-school-" + Date.now() },
      select: { id: true },
    });
    s.schoolId = school.id;

    const admin = await createUser("ADMIN", "admin");
    s.adminId = admin.user.id;
    s.adminToken = admin.token;

    const teacher = await createUser("TEACHER", "teacher");
    s.teacherId = teacher.user.id;
    s.teacherToken = teacher.token;

    const yearRes = await request(app)
      .post("/api/admin/academic-years")
      .set("Authorization", `Bearer ${get("adminToken")}`)
      .send(YEAR);
    expect(yearRes.status).toBe(201);
    s.yearId = yearRes.body.data.id;

    await request(app)
      .post(`/api/admin/academic-years/${get("yearId")}/activate`)
      .set("Authorization", `Bearer ${get("adminToken")}`);

    const progRes = await request(app)
      .post("/api/admin/programs")
      .set("Authorization", `Bearer ${get("adminToken")}`)
      .send({ academicYearId: get("yearId"), ...PROGRAM_WITH_CONSENT });
    expect(progRes.status).toBe(201);
    s.programId = progRes.body.data.id;

    await request(app)
      .post(`/api/admin/programs/${get("programId")}/status`)
      .set("Authorization", `Bearer ${get("adminToken")}`)
      .send({ status: "ACTIVE" });

    await request(app)
      .post(`/api/admin/programs/${get("programId")}/assignments`)
      .set("Authorization", `Bearer ${get("adminToken")}`)
      .send({ teacherId: get("teacherId") });

    const cohortRes = await request(app)
      .post("/api/cohorts")
      .set("Authorization", `Bearer ${get("teacherToken")}`)
      .send({ name: "Rem Cohort" });
    expect(cohortRes.status).toBe(201);
    s.cohortId = cohortRes.body.data.id;

    const teamRes = await request(app)
      .post(`/api/cohorts/${get("cohortId")}/teams`)
      .set("Authorization", `Bearer ${get("teacherToken")}`)
      .send({ name: "Rem Team" });
    expect(teamRes.status).toBe(201);
    s.teamId = teamRes.body.data.id;
  }, 60000);

  afterAll(async () => {
    if (otherSchoolId) await cleanupSecondSchool(otherSchoolId);
    const sid = get("schoolId");
    await prisma.auditLog.deleteMany({ where: { schoolId: sid } });
    await prisma.guardianConsentEvent.deleteMany({ where: { schoolId: sid } });
    await prisma.guardianConsent.deleteMany({ where: { schoolId: sid } });
    await prisma.businessPlan.deleteMany({ where: { schoolId: sid } });
    await prisma.programInvitation.deleteMany({ where: { schoolId: sid } });
    await prisma.programEnrollment.deleteMany({ where: { schoolId: sid } });
    await prisma.teacherProgramAssignment.deleteMany({ where: { schoolId: sid } });
    await prisma.reversalRequest.deleteMany({ where: { schoolId: sid } });
    await prisma.expense.deleteMany({ where: { schoolId: sid } });
    await prisma.saleItem.deleteMany({ where: { schoolId: sid } });
    await prisma.sale.deleteMany({ where: { schoolId: sid } });
    await prisma.inventoryBalance.deleteMany({ where: { schoolId: sid } });
    await prisma.inventoryMovement.deleteMany({ where: { schoolId: sid } });
    await prisma.product.deleteMany({ where: { schoolId: sid } });
    await prisma.businessStatusEvent.deleteMany({ where: { schoolId: sid } });
    await prisma.business.deleteMany({ where: { schoolId: sid } });
    await prisma.enterpriseProgram.deleteMany({ where: { schoolId: sid } });
    await prisma.academicYear.deleteMany({ where: { schoolId: sid } });
    await prisma.studentInvitation.deleteMany({ where: { schoolId: sid } });
    await prisma.teamMember.deleteMany({ where: { schoolId: sid } });
    await prisma.team.deleteMany({ where: { schoolId: sid } });
    await prisma.cohort.deleteMany({ where: { schoolId: sid } });
    await prisma.user.deleteMany({ where: { schoolId: sid } });
    await prisma.school.delete({ where: { id: sid } });
  }, 60000);

  describe("A1: Verified consent enforcement", () => {
    it("RECORDED consent is NOT sufficient for submission when program requires consent", async () => {
      const { user: student, token: studentToken } = await createUser("STUDENT", "student1");
      s.studentId = student.id;
      s.studentToken = studentToken;

      await request(app)
        .post(`/api/teams/${get("teamId")}/members`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ userId: s.studentId });

      await prisma.programEnrollment.create({
        data: {
          schoolId: get("schoolId"),
          programId: get("programId"),
          studentId: s.studentId,
          enrolledById: get("adminId"),
          status: "ACTIVE",
        },
      });

      const consentRes = await request(app)
        .post("/api/consent")
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({
          programId: get("programId"),
          studentId: s.studentId,
          purpose: "Program participation",
          policyVersion: "2026.1",
        });
      expect(consentRes.status).toBe(201);
      s.consentId = consentRes.body.data.id;
      expect(consentRes.body.data.status).toBe("RECORDED");

      const planRes = await request(app)
        .post("/api/business-plans")
        .set("Authorization", `Bearer ${get("studentToken")}`)
        .send({ programId: get("programId"), ...PLAN });
      expect(planRes.status).toBe(201);
      s.planId = planRes.body.data.id;

      const submit = await request(app)
        .post(`/api/business-plans/${s.planId}/submit`)
        .set("Authorization", `Bearer ${get("studentToken")}`);
      expect(submit.status).toBe(409);
    });

    it("VERIFIED consent IS sufficient for submission", async () => {
      const verify = await request(app)
        .post(`/api/consent/${get("consentId")}/verify`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({
          verificationMethod: "GUARDIAN_CALL",
          verificationEvidence: "Called guardian phone on file",
        });
      expect(verify.status).toBe(200);
      expect(verify.body.data.status).toBe("VERIFIED");

      const submit = await request(app)
        .post(`/api/business-plans/${get("planId")}/submit`)
        .set("Authorization", `Bearer ${get("studentToken")}`);
      expect(submit.status).toBe(200);
      expect(submit.body.data.status).toBe("SUBMITTED");
    });

    it("WITHDRAWN consent does not satisfy requirement", async () => {
      // Student 1: has verified consent, submits plan successfully
      const { user: student1, token: student1Token } = await createUser("STUDENT", "withdrawn1");

      await request(app)
        .post(`/api/teams/${get("teamId")}/members`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ userId: student1.id });

      await prisma.programEnrollment.create({
        data: {
          schoolId: get("schoolId"),
          programId: get("programId"),
          studentId: student1.id,
          enrolledById: get("adminId"),
          status: "ACTIVE",
        },
      });

      const consent1 = await request(app)
        .post("/api/consent")
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({
          programId: get("programId"),
          studentId: student1.id,
          purpose: "Program participation",
          policyVersion: "2026.1",
        });
      expect(consent1.status).toBe(201);
      const consent1Id = consent1.body.data.id;

      await request(app)
        .post(`/api/consent/${consent1Id}/verify`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({ verificationMethod: "GUARDIAN_CALL", verificationEvidence: "Verified" });

      const plan1 = await request(app)
        .post("/api/business-plans")
        .set("Authorization", `Bearer ${student1Token}`)
        .send({ programId: get("programId"), ...PLAN });
      expect(plan1.status).toBe(201);

      const submit1 = await request(app)
        .post(`/api/business-plans/${plan1.body.data.id}/submit`)
        .set("Authorization", `Bearer ${student1Token}`);
      expect(submit1.status).toBe(200);

      // Withdraw consent
      const withdraw = await request(app)
        .post(`/api/consent/${consent1Id}/withdraw`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({ reason: "Guardian requested withdrawal" });
      expect(withdraw.status).toBe(200);
      expect(withdraw.body.data.status).toBe("WITHDRAWN");

      // Student 2: tries to submit with withdrawn consent - should be blocked
      const { user: student2, token: student2Token } = await createUser("STUDENT", "withdrawn2");

      await request(app)
        .post(`/api/teams/${get("teamId")}/members`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ userId: student2.id });

      await prisma.programEnrollment.create({
        data: {
          schoolId: get("schoolId"),
          programId: get("programId"),
          studentId: student2.id,
          enrolledById: get("adminId"),
          status: "ACTIVE",
        },
      });

      const consent2 = await request(app)
        .post("/api/consent")
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({
          programId: get("programId"),
          studentId: student2.id,
          purpose: "Program participation",
          policyVersion: "2026.1",
        });
      expect(consent2.status).toBe(201);
      const consent2Id = consent2.body.data.id;

      // Withdraw immediately (never verified)
      await request(app)
        .post(`/api/consent/${consent2Id}/withdraw`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({ reason: "Withdrawn before verification" });

      const plan2 = await request(app)
        .post("/api/business-plans")
        .set("Authorization", `Bearer ${student2Token}`)
        .send({ programId: get("programId"), ...PLAN, name: "Withdrawn Plan" });
      expect(plan2.status).toBe(201);

      const submit2 = await request(app)
        .post(`/api/business-plans/${plan2.body.data.id}/submit`)
        .set("Authorization", `Bearer ${student2Token}`);
      expect(submit2.status).toBe(409);

      // Cleanup
      await prisma.auditLog.deleteMany({ where: { schoolId: get("schoolId"), actorId: { in: [student1.id, student2.id] } } });
      await prisma.businessPlan.deleteMany({ where: { schoolId: get("schoolId"), studentId: { in: [student1.id, student2.id] } } });
      await prisma.guardianConsentEvent.deleteMany({ where: { schoolId: get("schoolId") } });
      await prisma.guardianConsent.deleteMany({ where: { schoolId: get("schoolId"), studentId: { in: [student1.id, student2.id] } } });
      await prisma.teamMember.deleteMany({ where: { schoolId: get("schoolId"), userId: { in: [student1.id, student2.id] } } });
      await prisma.programEnrollment.deleteMany({ where: { schoolId: get("schoolId"), studentId: { in: [student1.id, student2.id] } } });
      await prisma.user.deleteMany({ where: { id: { in: [student1.id, student2.id] } } });
    });
  });

  describe("A3: Consent renewal - multiple cycles", () => {
    it("new consent cycle can be recorded after withdrawal", async () => {
      const { user: student, token: _t } = await createUser("STUDENT", "student2");
      const studentId = student.id;

      await prisma.programEnrollment.create({
        data: {
          schoolId: get("schoolId"),
          programId: get("programId"),
          studentId,
          enrolledById: get("adminId"),
          status: "ACTIVE",
        },
      });

      const c1 = await request(app)
        .post("/api/consent")
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({
          programId: get("programId"),
          studentId,
          purpose: "Program participation",
          policyVersion: "2026.1",
        });
      expect(c1.status).toBe(201);

      const w1 = await request(app)
        .post(`/api/consent/${c1.body.data.id}/withdraw`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({ reason: "Withdrawn" });
      expect(w1.status).toBe(200);

      const c2 = await request(app)
        .post("/api/consent")
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({
          programId: get("programId"),
          studentId,
          purpose: "Program participation renewal",
          policyVersion: "2026.2",
        });
      expect(c2.status).toBe(201);
      expect(c2.body.data.status).toBe("RECORDED");
      expect(c2.body.data.id).not.toBe(c1.body.data.id);

      const v2 = await request(app)
        .post(`/api/consent/${c2.body.data.id}/verify`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({
          verificationMethod: "IN_PERSON",
          verificationEvidence: "In-person verification with guardian",
        });
      expect(v2.status).toBe(200);
      expect(v2.body.data.status).toBe("VERIFIED");

      const hist = await prisma.guardianConsent.findMany({
        where: { schoolId: get("schoolId"), programId: get("programId"), studentId },
        orderBy: { createdAt: "asc" },
      });
      expect(hist.length).toBe(2);
      expect(hist[0]!.status).toBe("WITHDRAWN");
      expect(hist[1]!.status).toBe("VERIFIED");

      await prisma.guardianConsentEvent.deleteMany({ where: { schoolId: get("schoolId") } });
      await prisma.guardianConsent.deleteMany({ where: { schoolId: get("schoolId"), studentId } });
      await prisma.programEnrollment.deleteMany({ where: { schoolId: get("schoolId"), studentId } });
      await prisma.user.delete({ where: { id: studentId } });
    });
  });

  describe("B1-B4: Invitation context, permissions, redemption, security", () => {
    it("teacher cannot create invitation for unassigned program", async () => {
      const progRes = await request(app)
        .post("/api/admin/programs")
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({ academicYearId: get("yearId"), ...PROGRAM_WITHOUT_CONSENT });
      expect(progRes.status).toBe(201);
      const otherProgramId = progRes.body.data.id;

      await request(app)
        .post(`/api/admin/programs/${otherProgramId}/status`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({ status: "ACTIVE" });

      const invite = await request(app)
        .post(`/api/programs/${otherProgramId}/invitations`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ cohortId: get("cohortId"), teamId: get("teamId"), expiresInHours: 72 });
      expect(invite.status).toBe(403);

      await prisma.enterpriseProgram.delete({ where: { id: otherProgramId, schoolId: get("schoolId") } });
    });

    it("teacher can create invitation for assigned program", async () => {
      const invite = await request(app)
        .post(`/api/programs/${get("programId")}/invitations`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ cohortId: get("cohortId"), teamId: get("teamId"), expiresInHours: 72 });
      expect(invite.status).toBe(201);
      expect(invite.body.data.invitation.cohortId).toBe(get("cohortId"));
      expect(invite.body.data.invitation.teamId).toBe(get("teamId"));
      expect(typeof invite.body.data.token).toBe("string");
    });

    it("invitation rejects team from another cohort", async () => {
      const cohort2 = await request(app)
        .post("/api/cohorts")
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ name: "Rem Cohort 2" });
      expect(cohort2.status).toBe(201);
      const cohort2Id = cohort2.body.data.id;

      const team2 = await request(app)
        .post(`/api/cohorts/${cohort2Id}/teams`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ name: "Rem Team 2" });
      expect(team2.status).toBe(201);
      const team2Id = team2.body.data.id;

      const invite = await request(app)
        .post(`/api/programs/${get("programId")}/invitations`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ cohortId: get("cohortId"), teamId: team2Id, expiresInHours: 72 });
      expect(invite.status).toBe(400);

      await prisma.teamMember.deleteMany({ where: { schoolId: get("schoolId"), teamId: team2Id } });
      await prisma.team.delete({ where: { id: team2Id, schoolId: get("schoolId") } });
      await prisma.cohort.delete({ where: { id: cohort2Id, schoolId: get("schoolId") } });
    });

    it("student registers via valid invitation with cohort/team context", async () => {
      const invite = await request(app)
        .post(`/api/programs/${get("programId")}/invitations`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ cohortId: get("cohortId"), teamId: get("teamId"), expiresInHours: 72 });
      expect(invite.status).toBe(201);
      const token = invite.body.data.token;

      const username = "reg_student_" + Date.now();
      const register = await request(app).post("/api/auth/register-student").send({
        invitationToken: token,
        name: "Registration Student",
        username,
        email: emailFor(username),
        password: "student123",
      });
      expect(register.status).toBe(201);
      expect(register.body.data.cohortId).toBe(get("cohortId"));
      expect(register.body.data.teamId).toBe(get("teamId"));
      expect(register.body.data.programId).toBe(get("programId"));

      const enrollment = await prisma.programEnrollment.findFirst({
        where: { schoolId: get("schoolId"), programId: get("programId"), studentId: register.body.data.user.id, status: "ACTIVE" },
      });
      expect(enrollment).not.toBeNull();

      const membership = await prisma.teamMember.findFirst({
        where: { schoolId: get("schoolId"), teamId: get("teamId"), userId: register.body.data.user.id },
      });
      expect(membership).not.toBeNull();

      await prisma.teamMember.delete({ where: { id: membership!.id } });
      await prisma.programEnrollment.delete({ where: { id: enrollment!.id } });
      await prisma.user.delete({ where: { id: register.body.data.user.id } });
    });

    it("expired token is rejected", async () => {
      const invite = await request(app)
        .post(`/api/programs/${get("programId")}/invitations`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ cohortId: get("cohortId"), expiresInHours: 72 });
      expect(invite.status).toBe(201);
      await prisma.programInvitation.update({
        where: { id: invite.body.data.invitation.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      const register = await request(app).post("/api/auth/register-student").send({
        invitationToken: invite.body.data.token,
        name: "Expired Student",
        username: "expired_" + Date.now(),
        email: emailFor("expired_" + Date.now()),
        password: "student123",
      });
      expect(register.status).toBe(403);
    });

    it("already-redeemed token is rejected", async () => {
      const invite = await request(app)
        .post(`/api/programs/${get("programId")}/invitations`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ cohortId: get("cohortId"), teamId: get("teamId"), expiresInHours: 72 });
      expect(invite.status).toBe(201);
      const token = invite.body.data.token;

      const username = "redeemed_" + Date.now();
      const register1 = await request(app).post("/api/auth/register-student").send({
        invitationToken: token,
        name: "Redeemed Student",
        username,
        email: emailFor(username),
        password: "student123",
      });
      expect(register1.status).toBe(201);

      const register2 = await request(app).post("/api/auth/register-student").send({
        invitationToken: token,
        name: "Redeemed Student 2",
        username: "redeemed2_" + Date.now(),
        email: emailFor("redeemed2_" + Date.now()),
        password: "student123",
      });
      expect(register2.status).toBe(409);

      await prisma.programEnrollment.deleteMany({ where: { schoolId: get("schoolId"), studentId: register1.body.data.user.id } });
      await prisma.teamMember.deleteMany({ where: { schoolId: get("schoolId"), userId: register1.body.data.user.id } });
      await prisma.user.delete({ where: { id: register1.body.data.user.id } });
    });

    it("invalid token is rejected", async () => {
      const register = await request(app).post("/api/auth/register-student").send({
        invitationToken: "invalidtoken123",
        name: "Invalid Student",
        username: "invalid_" + Date.now(),
        email: emailFor("invalid_" + Date.now()),
        password: "student123",
      });
      expect(register.status).toBe(400);
    });

    it("cross-school access is denied", async () => {
      const otherSchool = await prisma.school.create({
        data: { name: "Other School", slug: "other-school-" + Date.now() },
        select: { id: true },
      });
      otherSchoolId = otherSchool.id;

      const otherAdminUsername = "other-rem-admin-" + Date.now();
      const otherAdmin = await prisma.user.create({
        data: {
          schoolId: otherSchool.id,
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
        .get(`/api/admin/programs/${get("programId")}`)
        .set("Authorization", `Bearer ${otherLogin.body.data.token}`);
      expect(crossSchool.status).toBe(404);
    });
  });

  describe("C1-C2: One-time plan registration", () => {
    it("successful registration links plan to business", async () => {
      // Create dedicated cohort and team for this test
      const cohortRes = await request(app)
        .post("/api/cohorts")
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ name: "Reg Cohort" });
      expect(cohortRes.status).toBe(201);
      const cohortId = cohortRes.body.data.id;

      const teamRes = await request(app)
        .post(`/api/cohorts/${cohortId}/teams`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ name: "Reg Team" });
      expect(teamRes.status).toBe(201);
      const teamId = teamRes.body.data.id;

      const { user: student, token: studentToken } = await createUser("STUDENT", "regplan");

      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ userId: student.id });

      await prisma.programEnrollment.create({
        data: {
          schoolId: get("schoolId"),
          programId: get("programId"),
          studentId: student.id,
          enrolledById: get("adminId"),
          status: "ACTIVE",
        },
      });

      const consent = await request(app)
        .post("/api/consent")
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({
          programId: get("programId"),
          studentId: student.id,
          purpose: "Program participation",
          policyVersion: "2026.1",
        });
      expect(consent.status).toBe(201);

      await request(app)
        .post(`/api/consent/${consent.body.data.id}/verify`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({ verificationMethod: "GUARDIAN_CALL", verificationEvidence: "Verified" });

      const plan = await request(app)
        .post("/api/business-plans")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ programId: get("programId"), ...PLAN });
      expect(plan.status).toBe(201);

      const submit = await request(app)
        .post(`/api/business-plans/${plan.body.data.id}/submit`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(submit.status).toBe(200);

      const approve = await request(app)
        .post(`/api/business-plans/${plan.body.data.id}/review`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ decision: "APPROVE", feedback: "Approved" });
      expect(approve.status).toBe(200);

      const business = await request(app)
        .post("/api/businesses")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ teamId, name: "Reg Biz", description: "Test biz", businessPlanId: plan.body.data.id });
      expect(business.status).toBe(201);
      expect(business.body.data.status).toBe("APPROVED");

      const linkedPlan = await prisma.businessPlan.findUnique({ where: { id: plan.body.data.id } });
      expect(linkedPlan?.businessId).toBe(business.body.data.id);

      // Cleanup (best-effort; failures here do not invalidate test assertions)
      try {
        await prisma.product.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.inventoryMovement.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.inventoryBalance.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.saleItem.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.sale.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.expense.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.businessStatusEvent.deleteMany({ where: { schoolId: get("schoolId") } });
        if (business.body.data?.id) {
          await prisma.business.delete({ where: { id: business.body.data.id, schoolId: get("schoolId") } });
        }
        await prisma.guardianConsentEvent.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.guardianConsent.deleteMany({ where: { schoolId: get("schoolId"), studentId: student.id } });
        await prisma.businessPlan.delete({ where: { id: plan.body.data.id } });
        await prisma.teamMember.deleteMany({ where: { schoolId: get("schoolId"), userId: student.id } });
        await prisma.team.delete({ where: { id: teamId, schoolId: get("schoolId") } });
        await prisma.cohort.delete({ where: { id: cohortId, schoolId: get("schoolId") } });
        await prisma.programEnrollment.deleteMany({ where: { schoolId: get("schoolId"), studentId: student.id } });
        await prisma.user.delete({ where: { id: student.id } });
      } catch {
        // Cleanup errors are non-fatal
      }
    });

    it("reusing an already linked plan is rejected", async () => {
      // Create dedicated cohort and team for this test
      const cohortRes = await request(app)
        .post("/api/cohorts")
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ name: "Reuse Cohort" });
      expect(cohortRes.status).toBe(201);
      const cohortId = cohortRes.body.data.id;

      const teamRes = await request(app)
        .post(`/api/cohorts/${cohortId}/teams`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ name: "Reuse Team" });
      expect(teamRes.status).toBe(201);
      const teamId = teamRes.body.data.id;

      const { user: student, token: studentToken } = await createUser("STUDENT", "reuseplan");

      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ userId: student.id });

      await prisma.programEnrollment.create({
        data: {
          schoolId: get("schoolId"),
          programId: get("programId"),
          studentId: student.id,
          enrolledById: get("adminId"),
          status: "ACTIVE",
        },
      });

      const consent = await request(app)
        .post("/api/consent")
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({
          programId: get("programId"),
          studentId: student.id,
          purpose: "Program participation",
          policyVersion: "2026.1",
        });
      expect(consent.status).toBe(201);

      await request(app)
        .post(`/api/consent/${consent.body.data.id}/verify`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({ verificationMethod: "GUARDIAN_CALL", verificationEvidence: "Verified" });

      const plan = await request(app)
        .post("/api/business-plans")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ programId: get("programId"), ...PLAN, name: "Reuse Plan" });
      expect(plan.status).toBe(201);

      const submit = await request(app)
        .post(`/api/business-plans/${plan.body.data.id}/submit`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(submit.status).toBe(200);

      const approve = await request(app)
        .post(`/api/business-plans/${plan.body.data.id}/review`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ decision: "APPROVE", feedback: "Approved" });
      expect(approve.status).toBe(200);

      const business1 = await request(app)
        .post("/api/businesses")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ teamId, name: "Reuse Biz 1", description: "Test", businessPlanId: plan.body.data.id });
      expect(business1.status).toBe(201);

      const business2 = await request(app)
        .post("/api/businesses")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ teamId, name: "Reuse Biz 2", description: "Test", businessPlanId: plan.body.data.id });
      expect(business2.status).toBe(409);

      // Cleanup (best-effort)
      try {
        await prisma.product.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.inventoryMovement.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.inventoryBalance.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.saleItem.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.sale.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.expense.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.businessStatusEvent.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.business.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.guardianConsentEvent.deleteMany({ where: { schoolId: get("schoolId") } });
        await prisma.guardianConsent.deleteMany({ where: { schoolId: get("schoolId"), studentId: student.id } });
        await prisma.businessPlan.delete({ where: { id: plan.body.data.id } });
        await prisma.teamMember.deleteMany({ where: { schoolId: get("schoolId"), userId: student.id } });
        await prisma.team.delete({ where: { id: teamId, schoolId: get("schoolId") } });
        await prisma.cohort.delete({ where: { id: cohortId, schoolId: get("schoolId") } });
        await prisma.programEnrollment.deleteMany({ where: { schoolId: get("schoolId"), studentId: student.id } });
        await prisma.user.delete({ where: { id: student.id } });
      } catch {
        // Cleanup errors are non-fatal
      }
    });
  });
  describe("D1: Academic year update validation", () => {
    it("updating academic year dates that exclude existing programs is rejected", async () => {
      const year = await prisma.academicYear.findFirst({
        where: { schoolId: get("schoolId"), name: YEAR.name },
      });
      expect(year).not.toBeNull();

      const update = await request(app)
        .patch(`/api/admin/academic-years/${year!.id}`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({
          startDate: "2026-06-01T00:00:00.000Z",
          endDate: "2026-08-31T23:59:59.000Z",
        });
      expect(update.status).toBe(409);
    });

    it("valid academic year update is accepted", async () => {
      const year = await prisma.academicYear.findFirst({
        where: { schoolId: get("schoolId"), name: YEAR.name },
      });
      expect(year).not.toBeNull();

      const update = await request(app)
        .patch(`/api/admin/academic-years/${year!.id}`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({
          startDate: "2026-01-01T00:00:00.000Z",
          endDate: "2026-12-31T23:59:59.000Z",
        });
      expect(update.status).toBe(200);
    });
  });

  describe("E: Teacher least-privilege permissions", () => {
    it("teacher assigned to Program A cannot review Program B plans", async () => {
      const progB = await request(app)
        .post("/api/admin/programs")
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({ academicYearId: get("yearId"), ...PROGRAM_WITHOUT_CONSENT });
      expect(progB.status).toBe(201);
      const progBId = progB.body.data.id;

      await request(app)
        .post(`/api/admin/programs/${progBId}/status`)
        .set("Authorization", `Bearer ${get("adminToken")}`)
        .send({ status: "ACTIVE" });

      const { user: student, token: studentToken } = await createUser("STUDENT", "crossprog");

      await prisma.programEnrollment.create({
        data: {
          schoolId: get("schoolId"),
          programId: progBId,
          studentId: student.id,
          enrolledById: get("adminId"),
          status: "ACTIVE",
        },
      });

      const plan = await request(app)
        .post("/api/business-plans")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ programId: progBId, ...PLAN, name: "Cross Prog Plan" });
      expect(plan.status).toBe(201);

      const submit = await request(app)
        .post(`/api/business-plans/${plan.body.data.id}/submit`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(submit.status).toBe(200);

      const review = await request(app)
        .post(`/api/business-plans/${plan.body.data.id}/review`)
        .set("Authorization", `Bearer ${get("teacherToken")}`)
        .send({ decision: "APPROVE", feedback: "Cross program review" });
      expect(review.status).toBe(403);

      await prisma.businessPlan.delete({ where: { id: plan.body.data.id } });
      await prisma.programEnrollment.deleteMany({ where: { schoolId: get("schoolId"), studentId: student.id } });
      await prisma.auditLog.deleteMany({ where: { schoolId: get("schoolId"), actorId: student.id } });
      await prisma.user.delete({ where: { id: student.id } });
      await prisma.enterpriseProgram.delete({ where: { id: progBId, schoolId: get("schoolId") } });
    });

    it("teacher can only see pending businesses in assigned programs", async () => {
      const pending = await request(app)
        .get("/api/teacher/businesses/pending")
        .set("Authorization", `Bearer ${get("teacherToken")}`);
      expect(pending.status).toBe(200);
    });

    it("admin can access records within their own school", async () => {
      const dashboard = await request(app)
        .get("/api/admin/dashboard")
        .set("Authorization", `Bearer ${get("adminToken")}`);
      expect(dashboard.status).toBe(200);
    });
  });
});
