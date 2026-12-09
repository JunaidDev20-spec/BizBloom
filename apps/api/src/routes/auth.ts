import { Router } from "express";
import prisma from "../lib/prisma.js";
import { verifyPassword } from "../lib/password.js";
import { signToken } from "../lib/jwt.js";
import { success, failure } from "../lib/api-response.js";
import { requireAuth } from "../middleware/auth.js";
import { loginSchema, registerStudentSchema } from "@bizbloom/shared";
import * as invitationService from "../services/invitation.js";
import { HttpError } from "../lib/errors.js";
import { env } from "../lib/env.js";
import { DEMO_ACCOUNTS } from "../lib/demo-accounts.js";

const router = Router();

// POST /api/auth/login
router.post("/login", async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const { email, password, schoolSlug } = parsed.data;

    // Find candidate users.  Email is unique per-school, not globally,
    // so the same email may exist in different schools.  If schoolSlug
    // is provided, scope the query to that school only.  Emails are
    // matched case-insensitively (email addresses are case-insensitive
    // by convention); the login schema also trims and lowercases input.
    const users = await prisma.user.findMany({
      where: {
        email: { equals: email, mode: "insensitive" },
        ...(schoolSlug ? { school: { slug: schoolSlug } } : {}),
      },
      include: { school: { select: { name: true, slug: true } } },
    });

    // Verify password against each candidate (bcrypt compare is the
    // authoritative check).  The first match wins.
    let matched = null as null | (typeof users)[number];
    for (const u of users) {
      if (verifyPassword(password, u.passwordHash)) {
        matched = u;
        break;
      }
    }

    if (!matched) {
      return failure(res, "Invalid email or password", 401);
    }

    if (matched.status === "SUSPENDED") {
      return failure(res, "This account has been suspended", 403);
    }

    const token = signToken({
      userId: matched.id,
      schoolId: matched.schoolId,
      role: matched.role,
      username: matched.username,
    });

    return success(res, {
      token,
      user: {
        id: matched.id,
        username: matched.username,
        email: matched.email,
        name: matched.name,
        role: matched.role,
        schoolId: matched.schoolId,
        school: matched.school,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/demo-credentials
// Development / demonstration ONLY.  Gated by DEMO_LOGIN_PANEL=true and
// disabled in production.  Returns the demo account credentials so the
// login page's Testing section can autofill the real login form.  The
// credentials still authenticate through the real /api/auth/login flow.
router.get("/demo-credentials", (_req, res) => {
  if (!env.DEMO_LOGIN_PANEL) {
    // Behave as if the route does not exist in production.
    return failure(res, "Not found", 404);
  }
  // Never cache: the demo account list can change (e.g. after a
  // rebrand or reseed) and a browser-cached response would autofill
  // outdated credentials into the login form.
  res.set("Cache-Control", "no-store");
  return success(
    res,
    DEMO_ACCOUNTS.map((a) => ({
      role: a.role,
      name: a.name,
      email: a.email,
      password: a.password,
    })),
  );
});

// GET /api/auth/me
router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id_schoolId: {
          id: req.user!.userId,
          schoolId: req.user!.schoolId,
        },
      },
      select: {
        id: true,
        username: true,
        email: true,
        name: true,
        role: true,
        status: true,
        schoolId: true,
        school: { select: { name: true, slug: true } },
      },
    });

    if (!user) {
      return failure(res, "User not found", 404);
    }

    // passwordHash is deliberately excluded from the select above.
    return success(res, user);
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/logout
// Stateless JWT: the client discards the token.  This endpoint exists
// for API symmetry and future blacklisting support.
router.post("/logout", requireAuth, (_req, res) => {
  return success(res, { message: "Logged out" });
});

// POST /api/auth/register-student
// Public endpoint: no authentication required (the invitation token
// is the authentication mechanism).  School and cohort come from the
// invitation record, never from the client.
router.post("/register-student", async (req, res, next) => {
  try {
    const parsed = registerStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }

    const result = await invitationService.registerStudent(parsed.data);

    // Return a token so the student can start using the app immediately
    const token = signToken({
      userId: result.user.id,
      schoolId: result.schoolId,
      role: "STUDENT",
      username: result.user.username,
    });

    return success(res, {
      token,
      user: result.user,
      schoolId: result.schoolId,
      cohortId: result.cohortId ?? null,
      teamId: result.teamId ?? null,
      programId: result.programId ?? null,
    }, 201);
  } catch (err) {
    if (err instanceof HttpError) {
      return failure(res, err.message, err.status);
    }
    next(err);
  }
});

export default router;
