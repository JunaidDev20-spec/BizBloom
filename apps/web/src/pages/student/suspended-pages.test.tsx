import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import Products from "./Products.tsx";
import RecordSale from "./RecordSale.tsx";
import { useBusiness } from "../../lib/useBusiness.ts";
import { api } from "../../lib/api.ts";

vi.mock("../../lib/useBusiness.ts", () => ({ useBusiness: vi.fn() }));
vi.mock("../../lib/api.ts", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

const suspendedBusiness = {
  id: "b1",
  name: "Suspended Co",
  status: "SUSPENDED",
  team: { name: "Team", cohort: { name: "Cohort" } },
};

beforeEach(() => {
  vi.mocked(useBusiness).mockReturnValue({
    businesses: [suspendedBusiness],
    selectedBusinessId: "b1",
    selectedBusiness: suspendedBusiness,
    selectBusiness: vi.fn(),
    refresh: vi.fn(),
    loading: false,
    error: "",
  });
  vi.mocked(api.get).mockResolvedValue([] as never);
});

describe("suspended student pages", () => {
  it("blocks product management and shows a suspension message", async () => {
    render(<Products />);
    expect(await screen.findByText("Business is suspended")).toBeInTheDocument();
    expect(screen.getByText(/Stock-in and product changes are blocked/i)).toBeInTheDocument();
  });

  it("blocks sale recording and shows a suspension message", async () => {
    render(<RecordSale />);
    expect(await screen.findByText("Business is suspended")).toBeInTheDocument();
    expect(screen.getByText(/New sales are blocked/i)).toBeInTheDocument();
  });
});