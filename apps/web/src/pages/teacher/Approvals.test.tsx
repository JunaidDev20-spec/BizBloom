import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Approvals from "./Approvals.tsx";
import { api } from "../../lib/api.ts";

vi.mock("../../lib/useAuth.ts", () => ({
  useAuth: () => ({ user: { id: "teacher-1", role: "TEACHER", name: "Teacher" } }),
}));

vi.mock("../../lib/api.ts", () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

const pending = [
  {
    id: "b1",
    name: "Pending Co",
    description: null,
    status: "PENDING",
    createdAt: new Date().toISOString(),
    team: {
      name: "Team",
      cohort: { name: "Cohort" },
      members: [{ user: { id: "s1", name: "Student", username: "student" } }],
    },
  },
];

beforeEach(() => {
  vi.mocked(api.get).mockReset();
  vi.mocked(api.post).mockReset();
  vi.mocked(api.get).mockResolvedValueOnce(pending as never).mockResolvedValue([] as never);
  vi.mocked(api.post).mockResolvedValue({} as never);
});

describe("Approvals", () => {
  it("submits approval with an idempotency key", async () => {
    render(<Approvals />);

    const approveButton = await screen.findByRole("button", { name: "Approve" });
    await userEvent.click(approveButton);

    const note = await screen.findByPlaceholderText("Optional feedback for the team...");
    await userEvent.type(note, "Looks good");

    const confirm = await screen.findByRole("button", { name: "Confirm Approve" });
    await userEvent.click(confirm);

    await waitFor(() => expect(api.post).toHaveBeenCalled());
    const [path, body, idempotencyKey] = vi.mocked(api.post).mock.calls[0]!;
    expect(path).toBe("/api/businesses/b1/approve");
    expect(body).toEqual({ note: "Looks good" });
    expect(typeof idempotencyKey).toBe("string");
    expect(idempotencyKey!.length).toBeGreaterThan(0);
  });
});