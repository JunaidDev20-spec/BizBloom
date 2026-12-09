import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/useAuth.ts";
import { api } from "../lib/api.ts";
import { Icon, Spinner } from "../components/ui.tsx";

/** Demo account descriptor served by the API's demo-credentials endpoint. */
interface DemoAccount {
  role: "ADMIN" | "TEACHER" | "STUDENT";
  name: string;
  email: string;
  password: string;
}

/** Left-panel illustration: a stylised 3D scene of young entrepreneurship
 *  (rocket, growth chart, coins) in the BizBloom lavender palette. */
function BizBloomIllustration() {
  return (
    <svg
      viewBox="0 0 420 420"
      className="h-auto w-full max-w-[340px] drop-shadow-2xl"
      role="img"
      aria-label="Young entrepreneurs launching a business"
    >
      <defs>
        <linearGradient id="ybk-rocket" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e3d7f7" />
        </linearGradient>
        <linearGradient id="ybk-coin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffd98a" />
          <stop offset="100%" stopColor="#f4a83c" />
        </linearGradient>
        <linearGradient id="ybk-chart" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#b7a0ea" />
          <stop offset="100%" stopColor="#ffffff" />
        </linearGradient>
        <radialGradient id="ybk-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* ambient glow */}
      <circle cx="210" cy="180" r="160" fill="url(#ybk-glow)" />

      {/* growth chart card */}
      <g transform="rotate(-8 140 300)">
        <rect x="60" y="230" width="200" height="130" rx="18" fill="#ffffff" opacity="0.16" />
        <rect x="70" y="240" width="180" height="110" rx="14" fill="#ffffff" opacity="0.95" />
        <path d="M95 320 L130 300 L165 310 L205 265 L235 275" fill="none" stroke="url(#ybk-chart)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M195 262 l14 5 -4 14" fill="none" stroke="#7a5cd8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* coins */}
      <g>
        <ellipse cx="315" cy="330" rx="34" ry="14" fill="#2f1f5e" opacity="0.25" />
        <circle cx="315" cy="305" r="34" fill="url(#ybk-coin)" />
        <circle cx="315" cy="305" r="24" fill="none" stroke="#b96f10" strokeWidth="4" opacity="0.5" />
        <path d="M315 291 l6 8 -6 8 -6 -8 z" fill="#8a5a0a" opacity="0.55" />
        <circle cx="270" cy="340" r="22" fill="url(#ybk-coin)" />
        <circle cx="356" cy="345" r="16" fill="url(#ybk-coin)" />
      </g>

      {/* rocket */}
      <g transform="translate(178 40)">
        <path d="M60 0 C95 34 108 96 92 150 L28 150 C12 96 25 34 60 0 z" fill="url(#ybk-rocket)" />
        <circle cx="60" cy="86" r="20" fill="#7a5cd8" />
        <circle cx="60" cy="86" r="20" fill="none" stroke="#5f47a8" strokeWidth="4" opacity="0.4" />
        <circle cx="60" cy="86" r="9" fill="#efe9fb" />
        <path d="M28 138 C14 150 8 168 10 186 C28 178 34 164 36 150 z" fill="#f472b6" />
        <path d="M92 138 C106 150 112 168 110 186 C92 178 86 164 84 150 z" fill="#f472b6" />
        <path d="M44 150 h32 l-8 30 h-16 z" fill="#f9a8d4" />
        <ellipse cx="60" cy="192" rx="20" ry="10" fill="#ff8fb0" opacity="0.85" />
        <ellipse cx="60" cy="206" rx="12" ry="7" fill="#ffd98a" />
        <ellipse cx="60" cy="219" rx="7" ry="4" fill="#fff3d6" />
      </g>

      {/* sparkles */}
      <g fill="#ffffff">
        <path d="M330 120 l5 12 12 5 -12 5 -5 12 -5 -12 -12 -5 12 -5 z" opacity="0.9" />
        <path d="M84 130 l4 9 9 4 -9 4 -4 9 -4 -9 -9 -4 9 -4 z" opacity="0.7" />
        <circle cx="360" cy="200" r="5" opacity="0.6" />
      </g>
    </svg>
  );
}

/** Testing section role card. */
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
        "group flex items-center gap-4 rounded-2xl border bg-surface p-4 text-left transition-all duration-200",
        "hover:-translate-y-0.5 hover:shadow-md focus-visible:-translate-y-0.5",
        selected
          ? "border-brand-500 ring-2 ring-brand-200 shadow-md"
          : "border-border-light shadow-xs hover:border-brand-300",
      ].join(" ")}
    >
      <span
        className={[
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-200",
          selected ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-600 group-hover:bg-brand-100",
        ].join(" ")}
      >
        <Icon name={icon} size={22} />
      </span>
      <span className="min-w-0">
        <span className="block text-card-heading text-text-primary">{title}</span>
        <span className="block truncate text-secondary">{description}</span>
      </span>
      {selected && (
        <span className="ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white" aria-hidden="true">
          <Icon name="check" size={12} />
        </span>
      )}
    </button>
  );
}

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

  // The Testing section is served (and therefore shown) only when the
  // backend demo panel is explicitly enabled (DEMO_LOGIN_PANEL=true and
  // a non-production environment).  In production the request 404s and
  // the section stays hidden.
  useEffect(() => {
    let cancelled = false;
    api
      .get<DemoAccount[]>("/api/auth/demo-credentials", { cache: "no-store" })
      .then((accounts) => {
        if (!cancelled && Array.isArray(accounts) && accounts.length > 0) {
          setDemoAccounts(accounts);
        }
      })
      .catch(() => {
        /* Demo panel disabled — hide the Testing section. */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (user) {
      navigate(user.role === "ADMIN" ? "/admin" : user.role === "TEACHER" ? "/teacher" : "/student");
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
    // Populate the real, controlled form fields.  No authentication
    // happens here — the evaluator still presses the Login button.
    setEmail(account.email);
    setPassword(account.password);
    setSelectedDemo(account.role);
    setError("");
  };

  const demoByRole = (role: DemoAccount["role"]) =>
    demoAccounts?.find((a) => a.role === role);

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-bg px-4 py-10 md:py-14">
      {/* Ambient background wash */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-brand-200 opacity-40 blur-3xl" />
        <div className="absolute -bottom-40 -right-24 h-[460px] w-[460px] rounded-full bg-brand-100 opacity-60 blur-3xl" />
      </div>

      <main className="relative w-full max-w-5xl">
        {/* ── Main authentication container ─────────────────────────── */}
        <section className="glass-strong grid w-full grid-cols-1 overflow-hidden rounded-[2rem] shadow-lg md:grid-cols-[46fr_54fr] lg:grid-cols-[46fr_54fr]">
          {/* LEFT — visual panel */}
          <div className="relative hidden items-stretch justify-center p-6 md:flex">
            <div className="relative flex w-full flex-col items-center justify-center overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-brand-400 via-brand-500 to-brand-700 px-6 py-10">
              <div aria-hidden="true" className="absolute -left-16 top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
              <div aria-hidden="true" className="absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-brand-300/30 blur-2xl" />

              <div className="relative z-10 flex items-center gap-2.5 self-start">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/95 text-base font-bold text-brand-700 shadow-sm">
                  B
                </span>
                <span className="text-lg font-semibold tracking-tight text-white">BizBloom</span>
              </div>

              <div className="relative z-10 mt-8 flex flex-1 items-center justify-center">
                <BizBloomIllustration />
              </div>

              <div className="relative z-10 mt-8 text-center">
                <p className="text-base font-semibold text-white">Learn. Launch. Grow.</p>
                <p className="mt-1 text-sm text-brand-100">
                  Real entrepreneurship skills for the next generation.
                </p>
              </div>
            </div>
          </div>

          {/* RIGHT — login form */}
          <div className="bg-surface/70 px-6 py-10 sm:px-10 md:px-12 md:py-12">
            {/* Mobile wordmark (the visual panel is hidden below md) */}
            <div className="mb-8 flex items-center gap-2.5 md:hidden">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-base font-bold text-white shadow-sm">
                B
              </span>
              <span className="text-lg font-semibold tracking-tight text-text-primary">BizBloom</span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-brand-800">
              Welcome to BizBloom
            </h1>
            <p className="mt-2 text-sm text-text-secondary">
              Empowering young entrepreneurs to build, learn and grow.
            </p>

            <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
              {/* Email */}
              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-text-muted">
                  Email Address
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" aria-hidden="true">
                    <Icon name="mail" size={17} />
                  </span>
                  <input
                    id="login-email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="you@school.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoFocus
                    className="h-12 w-full rounded-xl border border-border-medium bg-surface pl-11 pr-4 text-sm text-text-primary shadow-sm outline-none transition-all duration-150 placeholder:text-text-muted focus-visible:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-200"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-text-muted">
                  Password
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" aria-hidden="true">
                    <Icon name="lock" size={17} />
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="h-12 w-full rounded-xl border border-border-medium bg-surface pl-11 pr-12 text-sm text-text-primary shadow-sm outline-none transition-all duration-150 placeholder:text-text-muted focus-visible:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-200"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-text-muted transition-colors duration-150 hover:bg-surface-100 hover:text-text-primary"
                  >
                    <Icon name={showPassword ? "eyeOff" : "eye"} size={17} />
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || email.length === 0 || password.length === 0}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff6b5e] to-[#f0483e] text-[15px] font-semibold text-white shadow-md shadow-[#f0483e]/25 transition-all duration-200 hover:shadow-lg hover:brightness-105 active:translate-y-0.5 active:shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Spinner size="sm" />
                    Signing in…
                  </>
                ) : (
                  "Login"
                )}
              </button>
            </form>
          </div>
        </section>

        {/* ── Testing section ────────────────────────────────────────── */}
        {demoAccounts && (
          <section className="mt-10" aria-labelledby="testing-heading">
            <div className="mx-auto mb-4 h-px max-w-3xl bg-border-light" />
            <div className="text-center">
              <h2 id="testing-heading" className="text-lg font-semibold text-text-primary">
                Testing
              </h2>
              <p className="mt-1 text-sm text-text-muted">
                Explore BizBloom using the available demonstration accounts.
              </p>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:px-16">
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
      </main>
    </div>
  );
}
