import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BusinessProvider } from "./business-provider.tsx";
import { useBusiness } from "./useBusiness.ts";
import { api } from "./api.ts";

vi.mock("./useAuth.ts", () => ({
  useAuth: () => ({ user: { role: "STUDENT", id: "student-1" } }),
}));

vi.mock("./api.ts", () => ({
  api: { get: vi.fn() },
}));

const businesses = [
  { id: "b1", name: "Business One", status: "APPROVED", team: { name: "Team One", cohort: { name: "Cohort One" } } },
  { id: "b2", name: "Business Two", status: "APPROVED", team: { name: "Team Two", cohort: { name: "Cohort Two" } } },
];

function Consumer() {
  const { businesses: list, selectedBusiness, selectBusiness } = useBusiness();
  return (
    <div>
      <p>count:{list.length}</p>
      <p>selected:{selectedBusiness?.id ?? "none"}</p>
      <button onClick={() => selectBusiness("b2")}>select-two</button>
    </div>
  );
}

beforeEach(() => {
  vi.mocked(api.get).mockResolvedValue(businesses as never);
});

describe("BusinessProvider", () => {
  it("selects a business and persists the selection", async () => {
    render(
      <BusinessProvider>
        <Consumer />
      </BusinessProvider>,
    );

    await waitFor(() => expect(screen.getByText("count:2")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("selected:b1")).toBeInTheDocument());

    await userEvent.click(screen.getByText("select-two"));

    await waitFor(() => expect(screen.getByText("selected:b2")).toBeInTheDocument());
    expect(localStorage.getItem("youthbiz_selected_business")).toBe("b2");
  });

  it("falls back to an accessible business when the stored id is invalid", async () => {
    localStorage.setItem("youthbiz_selected_business", "missing-business");

    render(
      <BusinessProvider>
        <Consumer />
      </BusinessProvider>,
    );

    await waitFor(() => expect(screen.getByText("selected:b1")).toBeInTheDocument());
  });
});