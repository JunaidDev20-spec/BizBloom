import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Login from "./Login.tsx";
import { api } from "../lib/api.ts";

const { loginMock } = vi.hoisted(() => ({ loginMock: vi.fn() }));

vi.mock("../lib/useAuth.ts", () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    login: loginMock,
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("../lib/api.ts", () => ({
  api: { get: vi.fn(), post: vi.fn() },
  setToken: vi.fn(),
  clearToken: vi.fn(),
}));

const DEMO_ACCOUNTS = [
  { role: "ADMIN", name: "School Admin", email: "admin@bizbloom.demo", password: "admin123" },
  { role: "TEACHER", name: "Ms. Patel", email: "teacher@bizbloom.demo", password: "teacher123" },
  { role: "STUDENT", name: "Aarav Sharma", email: "student1@bizbloom.demo", password: "student123" },
];

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <Login />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  loginMock.mockReset();
});

describe("Login page", () => {
  it("renders the email and password login form", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("not found"));
    renderLogin();

    expect(await screen.findByLabelText("Email Address", { selector: "input" })).toBeInTheDocument();
    expect(screen.getByLabelText("Password", { selector: "input" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Login" })).toBeInTheDocument();
  });

  it("hides the Testing section when demo credentials are unavailable", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("not found"));
    renderLogin();

    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/api/auth/demo-credentials", { cache: "no-store" }));
    // Give the rejection handler a tick to settle.
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText("Testing")).not.toBeInTheDocument();
  });

  it("shows the Testing section with three role cards when demo credentials are served", async () => {
    vi.mocked(api.get).mockResolvedValue(DEMO_ACCOUNTS as never);
    renderLogin();

    expect(await screen.findByText("Testing")).toBeInTheDocument();
    expect(screen.getByText("Administration access.")).toBeInTheDocument();
    expect(screen.getByText("Educator access.")).toBeInTheDocument();
    expect(screen.getByText("Student access.")).toBeInTheDocument();
  });

  it.each(DEMO_ACCOUNTS.map((a) => [a.role, a]))(
    "the %s card autofills the login form with the demo credentials",
    async (_role, account) => {
      vi.mocked(api.get).mockResolvedValue(DEMO_ACCOUNTS as never);
      renderLogin();

      const card = await screen.findByRole("button", {
        name: `Use the ${account.role === "ADMIN" ? "Admin" : account.role === "TEACHER" ? "Teacher" : "Student"} demonstration account`,
      });
      await userEvent.click(card);

      expect(screen.getByLabelText("Email Address", { selector: "input" })).toHaveValue(account.email);
      expect(screen.getByLabelText("Password", { selector: "input" })).toHaveValue(account.password);
    },
  );

  it("does not authenticate when a demo card is clicked; only on Login", async () => {
    vi.mocked(api.get).mockResolvedValue(DEMO_ACCOUNTS as never);
    renderLogin();

    const card = await screen.findByRole("button", {
      name: /admin demonstration account/i,
    });
    await userEvent.click(card);

    expect(loginMock).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Email Address", { selector: "input" })).toHaveValue("admin@bizbloom.demo");
  });

  it("autofilled values can be edited before submitting", async () => {
    vi.mocked(api.get).mockResolvedValue(DEMO_ACCOUNTS as never);
    renderLogin();

    const card = await screen.findByRole("button", { name: /student demonstration account/i });
    await userEvent.click(card);

    const emailInput = screen.getByLabelText("Email Address", { selector: "input" });
    await userEvent.clear(emailInput);
    await userEvent.type(emailInput, "edited@bizbloom.demo");

    expect(emailInput).toHaveValue("edited@bizbloom.demo");
    expect(screen.getByLabelText("Password", { selector: "input" })).toHaveValue("student123");
  });

  it("submits the real credentials through the login flow", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("not found"));
    loginMock.mockResolvedValue({ role: "TEACHER", id: "u1" });
    renderLogin();

    await userEvent.type(screen.getByLabelText("Email Address", { selector: "input" }), "teacher@bizbloom.demo");
    await userEvent.type(screen.getByLabelText("Password", { selector: "input" }), "teacher123");
    await userEvent.click(screen.getByRole("button", { name: "Login" }));

    await waitFor(() =>
      expect(loginMock).toHaveBeenCalledWith("teacher@bizbloom.demo", "teacher123"),
    );
  });

  it("shows an error message when authentication fails", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("not found"));
    loginMock.mockRejectedValue(new Error("Invalid email or password"));
    renderLogin();

    await userEvent.type(screen.getByLabelText("Email Address", { selector: "input" }), "teacher@bizbloom.demo");
    await userEvent.type(screen.getByLabelText("Password", { selector: "input" }), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
  });

  it("toggles password visibility", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("not found"));
    renderLogin();

    const passwordInput = screen.getByLabelText("Password", { selector: "input" }) as HTMLInputElement;
    expect(passwordInput.type).toBe("password");

    await userEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(passwordInput.type).toBe("text");

    await userEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(passwordInput.type).toBe("password");
  });
});

