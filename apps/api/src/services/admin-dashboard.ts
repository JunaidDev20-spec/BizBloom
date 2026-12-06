import prisma from "../lib/prisma.js";

export async function getAdminDashboard(schoolId: string) {
  const [
    students,
    teachers,
    activeAcademicYear,
    activePrograms,
    teams,
    registeredBusinesses,
    pendingProposals,
    approvedActiveBusinesses,
    activeEnrollments,
    consentsRecorded,
    consentsVerified,
    consentsWithdrawn,
    draftPlans,
    submittedPlans,
    changeRequestedPlans,
  ] = await Promise.all([
    prisma.user.count({ where: { schoolId, role: "STUDENT" } }),
    prisma.user.count({ where: { schoolId, role: "TEACHER" } }),
    prisma.academicYear.findFirst({
      where: { schoolId, status: "ACTIVE" },
      select: { id: true, name: true, startDate: true, endDate: true },
    }),
    prisma.enterpriseProgram.count({ where: { schoolId, status: "ACTIVE" } }),
    prisma.team.count({ where: { schoolId } }),
    prisma.business.count({ where: { schoolId } }),
    prisma.businessPlan.count({ where: { schoolId, status: "SUBMITTED" } }),
    prisma.business.count({ where: { schoolId, status: "APPROVED" } }),
    prisma.programEnrollment.count({ where: { schoolId, status: "ACTIVE" } }),
    prisma.guardianConsent.count({ where: { schoolId, status: { in: ["RECORDED", "VERIFIED"] } } }),
    prisma.guardianConsent.count({ where: { schoolId, status: "VERIFIED" } }),
    prisma.guardianConsent.count({ where: { schoolId, status: "WITHDRAWN" } }),
    prisma.businessPlan.count({ where: { schoolId, status: "DRAFT" } }),
    prisma.businessPlan.count({ where: { schoolId, status: "SUBMITTED" } }),
    prisma.businessPlan.count({ where: { schoolId, status: "CHANGES_REQUESTED" } }),
  ]);

  return {
    students,
    teachers,
    activeAcademicYear,
    activePrograms,
    teams,
    registeredBusinesses,
    pendingProposals,
    approvedActiveBusinesses,
    activeEnrollments,
    consents: {
      recordedOrVerified: consentsRecorded,
      verified: consentsVerified,
      withdrawn: consentsWithdrawn,
    },
    plans: {
      draft: draftPlans,
      submitted: submittedPlans,
      changesRequested: changeRequestedPlans,
    },
  };
}