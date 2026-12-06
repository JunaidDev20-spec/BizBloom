import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { useBusiness } from "../../lib/useBusiness.ts";
import { BusinessSelector } from "../../components/BusinessSelector.tsx";
import { formatPaise } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Skeleton, Icon } from "../../components/ui.tsx";

interface Team {
  teamId: string;
  cohortId: string;
  team: { name: string; cohort: { name: string } };
}
interface Summary {
  revenue: number; cogs: number; grossProfit: number; operatingExpenses: number;
  netProfit: number; inventoryQuantity: number; inventoryValue: number;
}

// ─── Local design primitives (Admin Dashboard language) ──────────────────────

function Chip({ children, variant = "neutral" }: { children: React.ReactNode; variant?: "neutral" | "brand" | "warning" | "success" | "danger" }) {
  const styles: Record<string, string> = {
    neutral: "bg-surface-100 text-text-muted border-border-light",
    brand:   "bg-brand-50 text-brand-700 border-brand-200",
    warning: "bg-warning-50 text-warning-700 border-warning-200",
    success: "bg-success-50 text-success-700 border-success-200",
    danger:  "bg-danger-50 text-danger-700 border-danger-200",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", styles[variant])}>
      {children}
    </span>
  );
}

function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border-light bg-surface shadow-xs", className)}>{children}</div>;
}

function CardHead({
  title,
  subtitle,
  badge,
  action,
}: {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
      <div className="min-w-0">
        <h2 className="text-[14px] font-semibold text-text-primary leading-tight">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[11px] text-text-muted">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">{badge}{action}</div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  descriptor,
  iconPath,
  iconColor,
  bgClass,
  valueClass,
}: {
  label: string;
  value: string;
  descriptor: string;
  iconPath: string;
  iconColor: string;
  bgClass: string;
  valueClass: string;
}) {
  return (
    <div className="rounded-xl border border-border-light bg-surface p-5 shadow-xs">
      <div className={cn("flex h-9 w-9 items-center justify-center rounded-xl", bgClass)}>
        <Icon path={iconPath} size={17} className={iconColor} />
      </div>
      <div className="mt-3">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1">{label}</p>
        <p className={cn("text-[28px] font-bold tabular-nums leading-none", valueClass)}>{value}</p>
        <p className="mt-1.5 text-[11px] text-text-muted">{descriptor}</p>
      </div>
    </div>
  );
}

/** Horizontal 4-step progress indicator. */
function StepIndicator({ step }: { step: 0 | 1 | 2 | 3 | 4 }) {
  const steps = ["Team assigned", "Business registered", "Approved", "Operating"];
  return (
    <div className="px-5 py-5">
      <div className="flex items-start">
        {steps.map((label, i) => {
          const done = step > i + 1;
          const current = step === i + 1;
          return (
            <div key={label} className={cn("flex", i < steps.length - 1 ? "flex-1" : "")}>
              <div className="flex flex-col items-center gap-2">
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full border-2 shrink-0",
                    done && "bg-brand-500 border-brand-500",
                    current && "bg-surface border-brand-500 ring-4 ring-brand-100",
                    !done && !current && "bg-surface-200 border-surface-200",
                  )}
                  aria-current={current ? "step" : undefined}
                >
                  {done ? (
                    <svg className="h-3.5 w-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="3">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    <span className={cn("h-2 w-2 rounded-full", current ? "bg-brand-500" : "bg-surface-400")} />
                  )}
                </span>
                <span
                  className={cn(
                    "text-[10px] font-semibold whitespace-nowrap",
                    done || current ? "text-text-primary" : "text-text-muted",
                  )}
                >
                  {label}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div className="flex-1 h-[2px] mt-[13px] mx-2 rounded-full overflow-hidden bg-surface-200">
                  <div
                    className={cn("h-full rounded-full transition-all duration-300", step > i + 1 ? "bg-brand-500 w-full" : "w-0")}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function QuickActionCard({
  to,
  iconPath,
  iconColor,
  bgClass,
  label,
  description,
}: {
  to: string;
  iconPath: string;
  iconColor: string;
  bgClass: string;
  label: string;
  description: string;
}) {
  return (
    <Link to={to}>
      <div className={cn(
        "group relative flex flex-col gap-3 rounded-xl border border-border-light bg-surface p-5",
        "shadow-xs transition-all duration-150 hover:shadow-sm hover:border-border-medium cursor-pointer",
      )}>
        <div className={cn("flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-150 group-hover:brightness-95", bgClass)}>
          <Icon path={iconPath} size={17} className={iconColor} />
        </div>
        <div>
          <p className="text-[13px] font-semibold text-text-primary">{label}</p>
          <p className="mt-0.5 text-[11px] text-text-muted">{description}</p>
        </div>
        <span className="absolute bottom-0 left-5 right-5 h-[2px] rounded-t-full bg-brand-500/0 group-hover:bg-brand-500/40 transition-all duration-200" />
      </div>
    </Link>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-44" />
      </div>
      <Skeleton className="rounded-xl h-24" />
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border border-border-light bg-surface p-5 space-y-3">
            <Skeleton className="h-9 w-9 rounded-xl" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-7 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function StudentDashboard() {
  const { businesses, selectedBusiness: myBusiness, loading: businessLoading, error: businessError } = useBusiness();
  const [teams, setTeams] = useState<Team[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryError, setSummaryError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get<Team[]>("/api/students/me/team")
      .then(setTeams)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!myBusiness || myBusiness.status !== "APPROVED") {
        setSummary(null);
        setSummaryError("");
        return;
      }
      setSummaryError("");
      api.get<Summary>(`/api/businesses/${myBusiness.id}/summary`)
        .then((s) => { if (!cancelled) setSummary(s); })
        .catch((e) => { if (!cancelled) setSummaryError(e instanceof Error ? e.message : "Failed to load summary"); });
    }, 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [myBusiness]);

  if (loading || businessLoading) return <DashboardSkeleton />;
  if (error || businessError)
    return (
      <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">
        {error || businessError}
      </div>
    );

  const myTeam = teams[0];

  if (!myTeam && businesses.length === 0) {
    return (
      <div className="space-y-6 pb-8">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">My Business</p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">Student Dashboard</h1>
        </div>
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No team assigned</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              Your teacher will assign you to a team. Once assigned, you can register your business.
            </p>
            <div className="mt-3 flex gap-2 flex-wrap justify-center">
              <Link to="/student/business-plan"><Button size="sm" variant="outline">Business Plan</Button></Link>
              <Link to="/student/consent"><Button size="sm" variant="outline">Guardian Consent</Button></Link>
            </div>
          </div>
        </SectionCard>
      </div>
    );
  }

  // Step: 1 team, 2 registered, 3 approved, 4 operating (has summary)
  const progressStep: 0 | 1 | 2 | 3 | 4 = myTeam
    ? myBusiness
      ? myBusiness.status === "APPROVED"
        ? summary
          ? 4
          : 3
        : 2
      : 1
    : 0;

  const statusChipFor = (status: string) =>
    status === "PENDING" ? <Chip variant="warning">Pending Approval</Chip>
    : status === "APPROVED" ? <Chip variant="success">Approved</Chip>
    : status === "REJECTED" ? <Chip variant="danger">Rejected</Chip>
    : status === "SUSPENDED" ? <Chip variant="danger">Suspended</Chip>
    : <Chip>{status}</Chip>;

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
            My Business
          </p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
            {myBusiness ? myBusiness.name : "Student Dashboard"}
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            {myBusiness
              ? `${myBusiness.team.name} · ${myBusiness.team.cohort.name}`
              : "Track your business from registration to operation."}
          </p>
        </div>
        {myBusiness && statusChipFor(myBusiness.status)}
      </div>
      <BusinessSelector />

      {/* ── Progress indicator ──────────────────────────────────────────── */}
      <SectionCard>
        <CardHead
          title="Business progress"
          subtitle="Where you are on the journey from team to operating business"
        />
        <div className="border-t border-border-light">
          <StepIndicator step={progressStep} />
        </div>
      </SectionCard>

      {!myBusiness ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-12 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v2M12 18h.01M16 16v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">Your team hasn't registered a business yet</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              Register your business to start your enterprise journey and get teacher approval.
            </p>
            <Link to="/student/register-business" className="mt-3">
              <Button size="lg" className="gap-1.5">
                Register Your Business
                <Icon path="M14 5l7 7-7 7" size={14} />
              </Button>
            </Link>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-6">

          {/* ── Status banners ────────────────────────────────────────── */}
          {myBusiness.status === "PENDING" && (
            <div className="status-bg-warning flex items-start gap-3 rounded-xl border border-warning-200 px-5 py-4">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-warning-100">
                <Icon path="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" size={14} className="text-warning-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-warning-800">Waiting for teacher approval</p>
                <p className="mt-0.5 text-[12px] text-warning-700">
                  Your teacher needs to approve your business before you can record sales or add products.
                </p>
              </div>
            </div>
          )}

          {myBusiness.status === "REJECTED" && (
            <div className="status-bg-danger flex items-start gap-3 rounded-xl border border-danger-200 px-5 py-4">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-danger-100">
                <Icon path="M13 16h-1v-4h-1v1a2 2 0 00-2 2H7a2 2 0 00-2-2V5a2 2 0 012-2h6a2 2 0 012 2v1a2 2 0 00-2 2h-1v4z" size={14} className="text-danger-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-danger-800">Business registration was rejected</p>
                <p className="mt-0.5 text-[12px] text-danger-700">Contact your teacher for feedback.</p>
              </div>
            </div>
          )}

          {myBusiness.status === "SUSPENDED" && (
            <div className="status-bg-danger flex items-start gap-3 rounded-xl border border-danger-200 px-5 py-4">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-danger-100">
                <Icon path="M5 12H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M5 12V7a2 2 0 012-2h10a2 2 0 012 2v5" size={14} className="text-danger-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-danger-800">Business suspended</p>
                <p className="mt-0.5 text-[12px] text-danger-700">
                  Sales, expenses and stock-ins are blocked. Existing history remains available, and eligible team members can request a teacher-approved reversal.
                </p>
                <div className="mt-3">
                  <Link to="/student/transactions">
                    <Button size="sm" variant="outline">View Transactions</Button>
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* ── Approved: financials + quick actions ───────────────────── */}
          {myBusiness.status === "APPROVED" && (
            <>
              {summaryError && (
                <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">
                  {summaryError}
                </div>
              )}

              {summary && (
                <>
                  {/* Financial KPI cards — 2×2 grid */}
                  <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                    <KpiCard label="Revenue" value={formatPaise(summary.revenue)} descriptor="All-time sales"
                      iconPath="M13 9V3m6 6V3M3 12h18" iconColor="text-brand-600" bgClass="status-bg-brand" valueClass="text-brand-600" />
                    <KpiCard label="COGS" value={formatPaise(summary.cogs)} descriptor="Cost of goods sold"
                      iconPath="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4" iconColor="text-text-muted" bgClass="bg-surface-100" valueClass="text-text-primary" />
                    <KpiCard label="Net Profit" value={formatPaise(summary.netProfit)} descriptor="Revenue minus all costs"
                      iconPath="M9 19v-6a2 2 0 00-2-2H5a2 2 0 002 2v6a2 2 0 002 2h2a2 2 0 002-2z"
                      iconColor={summary.netProfit >= 0 ? "text-success-600" : "text-danger-600"}
                      bgClass={summary.netProfit >= 0 ? "status-bg-success" : "status-bg-danger"}
                      valueClass={summary.netProfit >= 0 ? "text-success-600" : "text-danger-600"} />
                    <KpiCard label="Inventory Value" value={formatPaise(summary.inventoryValue)} descriptor={`${summary.inventoryQuantity ?? 0} units on hand`}
                      iconPath="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4" iconColor="text-sky-600" bgClass="status-bg-sky" valueClass="text-sky-600" />
                  </div>

                  {/* Extra metrics */}
                  <div className="grid gap-4 md:grid-cols-3">
                    {[
                      { label: "Gross Profit", value: formatPaise(summary.grossProfit) },
                      { label: "Operating Expenses", value: formatPaise(summary.operatingExpenses) },
                      { label: "Items in Stock", value: String(summary.inventoryQuantity ?? 0) },
                    ].map((m) => (
                      <div key={m.label} className="rounded-xl border border-border-light bg-surface shadow-xs px-5 py-4">
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1">{m.label}</p>
                        <p className="text-[20px] font-bold tabular-nums leading-none text-text-primary">{m.value}</p>
                      </div>
                    ))}
                  </div>

                  {/* Quick action cards — 2×2 mobile, 4-across desktop */}
                  <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                    <QuickActionCard to="/student/sale" iconPath="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
                      iconColor="text-success-600" bgClass="status-bg-success" label="Record a Sale"
                      description="Log a new sale" />
                    <QuickActionCard to="/student/expense" iconPath="M17 9l2 2m0 0l2 2m-2-2l-2 2m2-2V5a2 2 0 00-2-2H5a2 2 0 002 2v14a2 2 0 002 2h12a2 2 0 002-2v-3"
                      iconColor="text-danger-600" bgClass="status-bg-danger" label="Record an Expense"
                      description="Log a business cost" />
                    <QuickActionCard to="/student/products" iconPath="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
                      iconColor="text-sky-600" bgClass="status-bg-sky" label="Products & Inventory"
                      description="Manage stock" />
                    <QuickActionCard to="/student/transactions" iconPath="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                      iconColor="text-brand-600" bgClass="status-bg-brand" label="Transaction History"
                      description="Review all activity" />
                  </div>

                  {/* Secondary links */}
                  <div className="flex flex-wrap gap-2">
                    <Link to="/student/financials"><Button variant="outline" size="sm">Financial Summary</Button></Link>
                    <Link to="/student/reversal-requests"><Button variant="outline" size="sm">Reversal Requests</Button></Link>
                    <Link to="/student/business-plan"><Button variant="outline" size="sm">Business Plan</Button></Link>
                    <Link to="/student/consent"><Button variant="outline" size="sm">Guardian Consent</Button></Link>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
