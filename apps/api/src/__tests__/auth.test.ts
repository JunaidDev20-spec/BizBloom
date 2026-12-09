import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { hashPassword } from "../lib/password.js";
import { createSecondSchool, cleanupSecondSchool, emailFor } from "./helpers.js";
import { DEMO_ACCOUNTS, findDemoAccount } from "../lib/demo-accounts.js";

const teacherDemo = findDemoAccount("TEACHER")!;
const adminDemo = findDemoAccount("ADMIN")!;
const studentDemo = findDemoAccount("STUDENT")!;

describe("POST /api/auth/login", () => {
  it("returns a token and user on valid teacher email/password", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: teacherDemo.email,
      password: teacherDemo.password,
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTypeOf("string");
    expect(res.body.data.user.email).toBe(teacherDemo.email);
    expect(res.body.data.user.username).toBe(teacherDemo.username);
    expect(res.body.data.user.role).toBe("TEACHER");
    expect(res.body.data.user).not.toHaveProperty("passwordHash");
  });

  it("returns a token and user on valid admin email/password", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: adminDemo.email,
      password: adminDemo.password,
    });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe("ADMIN");
  });

  it("returns a token and user on valid student email/password", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: studentDemo.email,
      password: studentDemo.password,
    });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe("STUDENT");
  });

  it("returns 401 on wrong password", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: teacherDemo.email,
      password: "wrong-password",
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("returns 401 on non-existent email", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: "no-such-user@test.example",
      password: "anything",
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("returns 400 on a malformed email address", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: "not-an-email",
      password: "somepass123",
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it("rejects a suspended account with 403", async () => {
    const second = await createSecondSchool();
    try {
      const res = await request(app).post("/api/auth/login").send({
        email: second.suspendedStudent.email,
        password: "suspended123",
      });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    } finally {
      await cleanupSecondSchool(second.school.id);
    }
  });

  it("rejects a token after the user is suspended", async () => {
    const second = await createSecondSchool();
    try {
      const username = "active_" + Date.now();
      const active = await prisma.user.create({
        data: {
          schoolId: second.school.id,
          name: "Active Student",
          username,
          email: emailFor(username),
          passwordHash: hashPassword("active123"),
          role: "STUDENT",
        },
        select: { id: true, username: true, email: true },
      });

      const login = await request(app).post("/api/auth/login").send({
        email: active.email,
        password: "active123",
      });
      expect(login.status).toBe(200);
      const token = login.body.data.token;

      const before = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
      expect(before.status).toBe(200);

      await prisma.user.update({ where: { id: active.id }, data: { status: "SUSPENDED" } });

      const after = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
      expect(after.status).toBe(401);
      expect(after.body.success).toBe(false);
    } finally {
      await cleanupSecondSchool(second.school.id);
    }
  });

  it("rejects missing credentials with 400", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: "",
      password: "",
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it("rejects a body without an email field with 400", async () => {
    const res = await request(app).post("/api/auth/login").send({
      password: "somepass123",
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it("does not accept a username in place of an email", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: teacherDemo.username,
      password: teacherDemo.password,
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe("GET /api/auth/me", () => {
  let token: string;

  beforeAll(async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: teacherDemo.email,
      password: teacherDemo.password,
    });
    token = res.body.data.token;
  });

  it("returns the authenticated user without passwordHash", async () => {
    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.email).toBe(teacherDemo.email);
    expect(res.body.data).not.toHaveProperty("passwordHash");
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get("/api/auth/me");

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("returns 401 with an invalid token", async () => {
    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", "Bearer invalid-token");

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});

describe("GET /api/auth/demo-credentials", () => {
  it("returns the demo accounts when the panel is enabled", async () => {
    const res = await request(app).get("/api/auth/demo-credentials");

    // The dev .env sets DEMO_LOGIN_PANEL=true, so the endpoint must
    // expose the three demo accounts (email + password for autofill).
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(DEMO_ACCOUNTS.length);
    for (const account of DEMO_ACCOUNTS) {
      const entry = res.body.data.find((d: { role: string }) => d.role === account.role);
      expect(entry.email).toBe(account.email);
      expect(entry.password).toBe(account.password);
    }
  });

  it("each returned demo account can actually authenticate", async () => {
    const res = await request(app).get("/api/auth/demo-credentials");
    expect(res.status).toBe(200);

    for (const entry of res.body.data) {
      const login = await request(app).post("/api/auth/login").send({
        email: entry.email,
        password: entry.password,
      });
      expect(login.status).toBe(200);
      expect(login.body.data.user.role).toBe(entry.role);
    }
  });
});

describe("POST /api/auth/logout", () => {
  it("returns success with a valid token", async () => {
    const login = await request(app).post("/api/auth/login").send({
      email: teacherDemo.email,
      password: teacherDemo.password,
    });
    const res = await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${login.body.data.token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).post("/api/auth/logout");

    expect(res.status).toBe(401);
  });
});
