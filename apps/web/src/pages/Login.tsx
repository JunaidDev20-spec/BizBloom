import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/useAuth.ts";
import { api } from "../lib/api.ts";
import { Icon, Spinner } from "../components/ui.tsx";
import { BrandLogo } from "../components/brand/BrandLogo.tsx";

/** Demo account descriptor served by the API's demo-credentials endpoint. */
interface DemoAccount {
  role: "ADMIN" | "TEACHER" | "STUDENT";
  name: string;
  email: string;
  password: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Decorative wave shapes at the base of the left panel
// Two organic curves in dark emerald and mint-tinted layers
// ─────────────────────────────────────────────────────────────────────────────
function PanelWaves() {
  return (
    <svg
      viewBox="0 0 500 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      {/* Back wave — deeper emerald */}
      <path
        d="M0 70 C70 30 150 100 250 55 C350 10 420 75 500 45 L500 140 L0 140 Z"
        fill="#165F4A"
        fillOpacity="0.55"
      />
      {/* Front wave — mint highlight */}
      <path
        d="M0 95 C90 55 200 115 320 78 C410 50 455 90 500 72 L500 140 L0 140 Z"
        fill="#2EC897"
        fillOpacity="0.14"
      />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Viewport corner leaf decorations — top-right and bottom-left
// Pure SVG, no raster, clipped to the corner area
// ─────────────────────────────────────────────────────────────────────────────
function CornerLeafTopRight() {
  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="pointer-events-none absolute -right-6 -top-6 h-48 w-48 select-none"
      aria-hidden="true"
    >
      {/* Large back leaf */}
      <path
        d="M200 0 C200 0 200 90 130 130 C80 158 20 160 0 180 C20 140 50 100 90 70 C130 40 170 10 200 0 Z"
        fill="#2EC897"
        fillOpacity="0.55"
      />
      {/* Smaller front leaf */}
      <path
        d="M200 40 C200 40 190 110 140 145 C100 170 55 175 40 190 C65 155 95 125 130 100 C162 76 188 52 200 40 Z"
        fill="#165F4A"
        fillOpacity="0.75"
      />
    </svg>
  );
}

function CornerLeafBottomLeft() {
  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="pointer-events-none absolute -bottom-6 -left-6 h-48 w-48 select-none"
      aria-hidden="true"
    >
      {/* Large back leaf */}
      <path
        d="M0 200 C0 200 0 110 70 70 C120 42 180 40 200 20 C180 60 150 100 110 130 C70 160 30 190 0 200 Z"
        fill="#2EC897"
        fillOpacity="0.55"
      />
      {/* Smaller front leaf */}
      <path
        d="M0 160 C0 160 10 90 60 55 C100 30 145 25 160 10 C135 45 105 75 70 100 C38 124 12 148 0 160 Z"
        fill="#165F4A"
        fillOpacity="0.75"
      />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Demo role card — Testing section below the main card
// ─────────────────────────────────────────────────────────────────────────────
function DemoRoleCard({
  title,
  description,
  icon,
  selected,
  onSelect,
}: {
  title: string;
  description: string;
  icon: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`Use the ${title} demonstration account`}
      className={[
        "group flex items-center gap-4 rounded-2xl border bg-white p-4 text-left transition-all duration-200",
        "hover:-translate-y-0.5 hover:shadow-md focus-visible:-translate-y-0.5",
        selected
          ? "border-brand-500 ring-2 ring-brand-200 shadow-md"
          : "border-border-light shadow-xs hover:border-brand-300",
      ].join(" ")}
    >
      <span
        className={[
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-200",
          selected
            ? "bg-brand-600 text-white"
            : "bg-brand-50 text-brand-600 group-hover:bg-brand-100",
        ].join(" ")}
      >
        <Icon name={icon} size={22} />
      </span>
      <span className="min-w-0">
        <span className="block text-card-heading text-text-primary">{title}</span>
        <span className="block truncate text-secondary">{description}</span>
      </span>
      {selected && (
        <span
          className="ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white"
          aria-hidden="true"
        >
          <Icon name="check" size={12} />
        </span>
      )}
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Login page
// ─────────────────────────────────────────────────────────────────────────────
export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[] | null>(null);
  const [selectedDemo, setSelectedDemo] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<DemoAccount[]>("/api/auth/demo-credentials", { cache: "no-store" })
      .then((accounts) => {
        if (!cancelled && Array.isArray(accounts) && accounts.length > 0) {
          setDemoAccounts(accounts);
        }
      })
      .catch(() => { /* Demo panel disabled */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (user) {
      navigate(
        user.role === "ADMIN" ? "/admin" : user.role === "TEACHER" ? "/teacher" : "/student",
      );
    }
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const u = await login(email, password);
      navigate(u.role === "ADMIN" ? "/admin" : u.role === "TEACHER" ? "/teacher" : "/student");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const applyDemoAccount = (account: DemoAccount) => {
    setEmail(account.email);
    setPassword(account.password);
    setSelectedDemo(account.role);
    setError("");
  };

  const demoByRole = (role: DemoAccount["role"]) =>
    demoAccounts?.find((a) => a.role === role);

  /* ── Shared input focus handlers ─────────────────────────────────────── */
  const onInputFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.style.borderColor = "#165F4A";
    e.currentTarget.style.boxShadow = "0 0 0 3px rgba(46,200,151,0.20)";
  };
  const onInputBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.style.borderColor = "";
    e.currentTarget.style.boxShadow = "";
  };

  return (
    /* ── Page shell ─────────────────────────────────────────────────────── */
    <div
      className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden px-4 py-10 sm:py-12"
      style={{ backgroundColor: "#F0EEE5" }}
    >
      {/* Corner leaf decorations — fixed to the viewport wrapper */}
      <CornerLeafTopRight />
      <CornerLeafBottomLeft />

      {/* ── Main authentication card ─────────────────────────────────────── */}
      <div
        className="relative z-10 flex w-full overflow-hidden"
        style={{
          maxWidth: "1040px",
          minHeight: "680px",
          borderRadius: "40px",
          boxShadow:
            "0 8px 48px -8px rgba(11,46,36,0.18), 0 2px 16px -4px rgba(11,46,36,0.10)",
        }}
      >
        {/* ── LEFT PANEL: Branding ─────────────────────────────────────────── */}
        <div
          className="relative flex flex-col overflow-hidden"
          style={{
            backgroundColor: "#0B2E24",
            width: "50%",
            flexShrink: 0,
          }}
        >
          {/* Inner padding container */}
          <div className="relative z-10 flex flex-1 flex-col px-10 pb-0 pt-10 xl:px-12 xl:pt-12">

            {/* Logo + wordmark */}
            <div className="flex items-center gap-3">
              <BrandLogo variant="full" surface="dark" size="lg" />
            </div>

            {/* Brand ecosystem pill */}
            <div className="mt-10 xl:mt-12">
              <span
                className="inline-flex items-center rounded-full border px-4 py-1.5 text-[11px] font-semibold uppercase"
                style={{
                  letterSpacing: "0.12em",
                  borderColor: "#2EC897",
                  color: "#2EC897",
                  backgroundColor: "rgba(46,200,151,0.10)",
                }}
              >
                The Entrepreneurship Ecosystem
              </span>
            </div>

            {/* Main headline */}
            <h1
              className="mt-7 font-bold text-white xl:mt-8"
              style={{
                fontSize: "clamp(2.1rem, 3.5vw, 2.75rem)",
                lineHeight: "1.12",
                letterSpacing: "-0.025em",
              }}
            >
              Every great idea
              <br />
              deserves room
              <br />
              <span style={{ color: "#2EC897" }}>to grow.</span>
            </h1>

            {/* Supporting copy */}
            <p
              className="mt-6 max-w-xs text-[15px] leading-relaxed xl:mt-7"
              style={{ color: "rgba(247,245,236,0.70)", lineHeight: "1.65" }}
            >
              Learn financial literacy, build real businesses,
              <br />
              and develop future-ready skills in school.
            </p>

            {/* Flexible spacer */}
            <div className="flex-1" />

            {/* Tagline with flanking lines */}
            <div
              className="mb-7 flex items-center gap-4"
              style={{ color: "#D9B871" }}
            >
              <div className="h-px flex-1" style={{ backgroundColor: "rgba(217,184,113,0.35)" }} />
              <span
                className="text-[11px] font-semibold uppercase tracking-[0.20em] whitespace-nowrap"
              >
                Think. Build. Learn. Grow.
              </span>
              <div className="h-px flex-1" style={{ backgroundColor: "rgba(217,184,113,0.35)" }} />
            </div>
          </div>

          {/* Wave decoration — anchored to panel bottom */}
          <div className="relative z-0" style={{ marginTop: "auto" }}>
            <PanelWaves />
          </div>
        </div>

        {/* ── RIGHT PANEL: Authentication ───────────────────────────────────── */}
        <div
          className="flex flex-1 flex-col items-center justify-center px-10 py-12 xl:px-14 xl:py-14"
          style={{ backgroundColor: "#F7F5EC" }}
        >
          <div className="w-full" style={{ maxWidth: "400px" }}>

            {/* Welcome badge */}
            <div className="mb-5">
              <span
                className="inline-flex items-center rounded-full px-4 py-1.5 text-[11px] font-bold uppercase"
                style={{
                  letterSpacing: "0.12em",
                  backgroundColor: "rgba(46,200,151,0.15)",
                  color: "#0B2E24",
                }}
              >
                Welcome Back
              </span>
            </div>

            {/* Page heading */}
            <h2
              className="font-bold"
              style={{
                fontSize: "clamp(1.75rem, 2.6vw, 2.1rem)",
                color: "#0B2E24",
                lineHeight: "1.15",
                letterSpacing: "-0.025em",
              }}
            >
              Sign in to Biznovia
            </h2>

            {/* Sub-heading */}
            <p
              className="mt-2 text-[14px] leading-relaxed"
              style={{ color: "#4A5568" }}
            >
              Continue your journey of building, learning and growing.
            </p>

            {/* Form */}
            <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>

              {/* Email field */}
              <div>
                {/* Icon + label row */}
                <div className="mb-2 flex items-center gap-2">
                  <span style={{ color: "#165F4A" }} aria-hidden="true">
                    <Icon name="mail" size={15} />
                  </span>
                  <label
                    htmlFor="login-email"
                    className="text-[13px] font-semibold"
                    style={{ color: "#0B2E24" }}
                  >
                    Email Address
                  </label>
                </div>
                <input
                  id="login-email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="Enter your email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                  className="w-full bg-white text-[14px] text-text-primary placeholder:text-text-muted outline-none transition-all duration-150"
                  style={{
                    height: "56px",
                    borderRadius: "15px",
                    border: "1.5px solid #D1D5DB",
                    paddingLeft: "18px",
                    paddingRight: "18px",
                  }}
                  onFocus={onInputFocus}
                  onBlur={onInputBlur}
                />
              </div>

              {/* Password field */}
              <div>
                {/* Icon + label row */}
                <div className="mb-2 flex items-center gap-2">
                  <span style={{ color: "#165F4A" }} aria-hidden="true">
                    <Icon name="lock" size={15} />
                  </span>
                  <label
                    htmlFor="login-password"
                    className="text-[13px] font-semibold"
                    style={{ color: "#0B2E24" }}
                  >
                    Password
                  </label>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full bg-white text-[14px] text-text-primary placeholder:text-text-muted outline-none transition-all duration-150"
                    style={{
                      height: "56px",
                      borderRadius: "15px",
                      border: "1.5px solid #D1D5DB",
                      paddingLeft: "18px",
                      paddingRight: "52px",
                    }}
                    onFocus={onInputFocus}
                    onBlur={onInputBlur}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-text-muted transition-colors duration-150 hover:text-text-primary"
                  >
                    <Icon name={showPassword ? "eyeOff" : "eye"} size={17} />
                  </button>
                </div>
              </div>

              {/* Error banner */}
              {error && (
                <div
                  className="rounded-xl border px-4 py-3 text-sm"
                  style={{
                    backgroundColor: "var(--color-danger-50)",
                    borderColor: "var(--color-danger-200)",
                    color: "var(--color-danger-700)",
                  }}
                  role="alert"
                >
                  {error}
                </div>
              )}

              {/* Submit button
                  Visible label: "Sign In →"
                  Accessible name via aria-label keeps "Login" for existing tests  */}
              <button
                type="submit"
                aria-label="Login"
                disabled={loading || email.length === 0 || password.length === 0}
                className="group flex w-full items-center justify-center gap-3 font-semibold text-white transition-all duration-200 hover:brightness-110 active:translate-y-px active:shadow-sm disabled:cursor-not-allowed disabled:opacity-55"
                style={{
                  height: "58px",
                  borderRadius: "15px",
                  backgroundColor: "#165F4A",
                  fontSize: "16px",
                  letterSpacing: "-0.01em",
                  boxShadow: "0 4px 18px -2px rgba(22,95,74,0.40)",
                }}
              >
                {loading ? (
                  <>
                    <Spinner size="sm" />
                    <span>Signing in…</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="transition-transform duration-150 group-hover:translate-x-0.5"
                    >
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </>
                )}
              </button>
            </form>

            {/* Security message with flanking separators */}
            <div className="mt-6 flex items-center gap-3">
              <div className="h-px flex-1" style={{ backgroundColor: "rgba(11,46,36,0.12)" }} />
              <div className="flex items-center gap-1.5" style={{ color: "rgba(11,46,36,0.50)" }}>
                <Icon name="shield" size={13} />
                <span className="text-[12px]">
                  Secure access to your Biznovia workspace.
                </span>
              </div>
              <div className="h-px flex-1" style={{ backgroundColor: "rgba(11,46,36,0.12)" }} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Testing section (demo panel, hidden in production) ───────────── */}
      {demoAccounts && (
        <section
          className="relative z-10 mt-10 w-full"
          style={{ maxWidth: "1040px" }}
          aria-labelledby="testing-heading"
        >
          <div className="mb-5 h-px w-full" style={{ backgroundColor: "rgba(11,46,36,0.12)" }} />
          <div className="text-center">
            <h2
              id="testing-heading"
              className="text-lg font-semibold"
              style={{ color: "#0B2E24" }}
            >
              Testing
            </h2>
            <p className="mt-1 text-sm text-text-muted">
              Explore Biznovia using the available demonstration accounts.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <DemoRoleCard
              title="Admin"
              description="Administration access."
              icon="shield"
              selected={selectedDemo === "ADMIN"}
              onSelect={() => {
                const acc = demoByRole("ADMIN");
                if (acc) applyDemoAccount(acc);
              }}
            />
            <DemoRoleCard
              title="Teacher"
              description="Educator access."
              icon="graduationCap"
              selected={selectedDemo === "TEACHER"}
              onSelect={() => {
                const acc = demoByRole("TEACHER");
                if (acc) applyDemoAccount(acc);
              }}
            />
            <DemoRoleCard
              title="Student"
              description="Student access."
              icon="user"
              selected={selectedDemo === "STUDENT"}
              onSelect={() => {
                const acc = demoByRole("STUDENT");
                if (acc) applyDemoAccount(acc);
              }}
            />
          </div>
        </section>
      )}
    </div>
  );
}
