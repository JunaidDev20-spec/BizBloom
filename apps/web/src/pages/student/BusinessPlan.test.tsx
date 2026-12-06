import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import StudentBusinessPlan from "./BusinessPlan.tsx";
import { api } from "../../lib/api.ts";

vi.mock("../../lib/api.ts", () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

beforeEach(() => {
  vi.mocked(api.get).mockReset();
});

describe("StudentBusinessPlan", () => {
  it("shows an empty state when no programs are available", async () => {
    vi.mocked(api.get).mockImplementation(((path: string) => {
      if (path === "/api/programs") return Promise.resolve([]);
      if (path === "/api/business-plans/mine") return Promise.resolve([]);
      return Promise.resolve([]);
    }) as never);
    render(<StudentBusinessPlan />);
    expect(await screen.findByText("No programs available")).toBeInTheDocument();
  });
});