import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminDashboard from "./Dashboard.tsx";
import { api } from "../../lib/api.ts";

vi.mock("../../lib/api.ts", () => ({
  api: { get: vi.fn() },
}));

const emptyDashboard = {
  students: 0,
  teachers: 0,
  activeAcademicYear: null,
  activePrograms: 0,
  teams: 0,
  registeredBusinesses: 0,
  pendingProposals: 0,
  approvedActiveBusinesses: 0,
  activeEnrollments: 0,
  consents: { recordedOrVerified: 0, verified: 0, withdrawn: 0 },
  plans: { draft: 0, submitted: 0, changesRequested: 0 },
};

beforeEach(() => {
  vi.mocked(api.get).mockReset();
});

describe("AdminDashboard", () => {
  it("renders the institution overview title and no-year warning when setup is empty", async () => {
    vi.mocked(api.get).mockResolvedValue(emptyDashboard as never);
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    expect(await screen.findByText("Institution overview")).toBeInTheDocument();
    // No active year → warning banner appears
    expect(screen.getByText("No active academic year")).toBeInTheDocument();
    // Business section shows its empty state
    expect(screen.getByText("No businesses registered")).toBeInTheDocument();
    // Plan section shows its empty state
    expect(screen.getByText("No business plans yet")).toBeInTheDocument();
    // Consent section shows its empty state
    expect(screen.getByText("No consent records")).toBeInTheDocument();
  });

  it("shows the API error message when the request fails", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("Dashboard unavailable") as never);
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    expect(await screen.findByText("Dashboard unavailable")).toBeInTheDocument();
  });

  it("renders primary metric values and active academic year name", async () => {
    vi.mocked(api.get).mockResolvedValue({
      ...emptyDashboard,
      students: 12,
      teachers: 3,
      activeAcademicYear: {
        id: "y1",
        name: "2026-2027",
        startDate: "2026-01-01",
        endDate: "2026-12-31",
      },
    } as never);
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    await screen.findByText("Institution overview");
    // Student count renders
    expect(screen.getByText("12")).toBeInTheDocument();
    // Teacher count renders
    expect(screen.getByText("3")).toBeInTheDocument();
    // Academic year name appears in the page description
    expect(screen.getByText(/2026-2027/)).toBeInTheDocument();
    // With an active year the warning banner must NOT appear
    expect(screen.queryByText("No active academic year")).not.toBeInTheDocument();
  });

  it("business breakdown uses only business-status counts, not plan counts", async () => {
    // 10 total businesses: 7 APPROVED, 3 not approved (PENDING/REJECTED/SUSPENDED).
    // pendingProposals is a business-plan count — it must not appear inside the business section.
    vi.mocked(api.get).mockResolvedValue({
      ...emptyDashboard,
      registeredBusinesses: 10,
      approvedActiveBusinesses: 7,
      pendingProposals: 5,          // plan count, unrelated to business statuses
    } as never);
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    await screen.findByText("Institution overview");

    // Both values must appear (HBar legend + StatPill both render the number)
    expect(screen.getAllByText("7").length).toBeGreaterThanOrEqual(1);  // approved businesses
    expect(screen.getAllByText("3").length).toBeGreaterThanOrEqual(1);  // not-approved (10 - 7)

    // "Not approved" appears in both the HBar legend and the StatPill label
    expect(screen.getAllByText("Not approved").length).toBeGreaterThanOrEqual(1);

    // A "Pending" label in the business section would incorrectly mix plan counts
    // into business statuses. With zero plans, "Pending" must not appear anywhere.
    expect(screen.queryByText("Pending")).not.toBeInTheDocument();
  });

  it("consent Recorded pill shows pending-verification count (recordedOrVerified minus verified)", async () => {
    // recordedOrVerified = 8 means 8 records with status RECORDED or VERIFIED.
    // verified = 5 means 5 of those are VERIFIED.
    // So "Recorded" (awaiting verification) = 8 - 5 = 3.
    vi.mocked(api.get).mockResolvedValue({
      ...emptyDashboard,
      consents: { recordedOrVerified: 8, verified: 5, withdrawn: 2 },
    } as never);
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    await screen.findByText("Institution overview");

    // Verified count
    expect(screen.getByText("5")).toBeInTheDocument();
    // Recorded (pending-verification) count: 8 - 5 = 3
    expect(screen.getByText("3")).toBeInTheDocument();
    // Withdrawn count
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("consent section shows empty state when all consent counts are zero", async () => {
    vi.mocked(api.get).mockResolvedValue({
      ...emptyDashboard,
      consents: { recordedOrVerified: 0, verified: 0, withdrawn: 0 },
    } as never);
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    await screen.findByText("Institution overview");
    expect(screen.getByText("No consent records")).toBeInTheDocument();
  });

  it("renders plan breakdown pills from the plans object", async () => {
    vi.mocked(api.get).mockResolvedValue({
      ...emptyDashboard,
      plans: { draft: 4, submitted: 6, changesRequested: 2 },
    } as never);
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    await screen.findByText("Institution overview");

    // Values appear in both the HBar legend and the StatPill — use getAllByText
    expect(screen.getAllByText("6").length).toBeGreaterThanOrEqual(1);  // submitted → "To review"
    expect(screen.getAllByText("2").length).toBeGreaterThanOrEqual(1);  // changesRequested
    expect(screen.getAllByText("4").length).toBeGreaterThanOrEqual(1);  // draft

    // Labels also appear in both HBar legend and StatPill
    expect(screen.getAllByText("To review").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Changes req.").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Draft").length).toBeGreaterThanOrEqual(1);

    // The card heading is a unique h3
    expect(screen.getByRole("heading", { name: "Business plans" })).toBeInTheDocument();
  });
});
