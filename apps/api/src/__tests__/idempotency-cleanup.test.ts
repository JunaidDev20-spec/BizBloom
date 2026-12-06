import { describe, it, expect, beforeAll, afterAll } from "vitest";
import prisma from "../lib/prisma.js";
import { cleanupExpiredIdempotencyKeys } from "../services/idempotency.js";
import { createSecondSchool, cleanupSecondSchool } from "./helpers.js";

let secondSchoolId: string;
let teacherId: string;

beforeAll(async () => {
  const second = await createSecondSchool();
  secondSchoolId = second.school.id;
  teacherId = second.teacher.id;
});

afterAll(async () => {
  if (secondSchoolId) await cleanupSecondSchool(secondSchoolId).catch(() => {});
});

describe("idempotency cleanup", () => {
  it("deletes only COMPLETED and EXPIRED records past the retention window", async () => {
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const active = new Date(Date.now() + 60 * 60 * 1000);

    const completedOld = await prisma.idempotencyKey.create({
      data: { schoolId: secondSchoolId, userId: teacherId, operation: "CLEANUP_TEST", key: "completed-old", requestHash: "h1", status: "COMPLETED", expiresAt: old },
    });
    const expiredOld = await prisma.idempotencyKey.create({
      data: { schoolId: secondSchoolId, userId: teacherId, operation: "CLEANUP_TEST", key: "expired-old", requestHash: "h2", status: "EXPIRED", expiresAt: old },
    });
    const processingOld = await prisma.idempotencyKey.create({
      data: { schoolId: secondSchoolId, userId: teacherId, operation: "CLEANUP_TEST", key: "processing-old", requestHash: "h3", status: "PROCESSING", expiresAt: old },
    });
    const completedActive = await prisma.idempotencyKey.create({
      data: { schoolId: secondSchoolId, userId: teacherId, operation: "CLEANUP_TEST", key: "completed-active", requestHash: "h4", status: "COMPLETED", expiresAt: active },
    });

    const deleted = await cleanupExpiredIdempotencyKeys(1);
    expect(deleted).toBeGreaterThanOrEqual(2);

    const remaining = await prisma.idempotencyKey.findMany({
      where: {
        schoolId: secondSchoolId,
        key: { in: ["completed-old", "expired-old", "processing-old", "completed-active"] },
      },
      select: { key: true, status: true },
    });

    expect(remaining).toEqual(
      expect.arrayContaining([
        { key: "processing-old", status: "PROCESSING" },
        { key: "completed-active", status: "COMPLETED" },
      ]),
    );
    expect(remaining.some((row) => row.key === "completed-old")).toBe(false);
    expect(remaining.some((row) => row.key === "expired-old")).toBe(false);

    await prisma.idempotencyKey.deleteMany({ where: { id: { in: [completedOld.id, expiredOld.id, processingOld.id, completedActive.id] } } });
  });
});