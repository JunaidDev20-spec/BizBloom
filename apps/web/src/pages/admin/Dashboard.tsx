import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import {
  Button,
  ErrorBanner,
  Icon,
  Skeleton,
} from "../../components/ui.tsx";
import { cn } from "../../lib/cn.ts";

// ─── API response type ────────────────────────────────────────────────────────

interface Dashboard {
  students: number;
  teachers: number;
  activeAcademicYear: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
  } | null;
  activePrograms: number;
  teams: number;
  registeredBusinesses: number;
  pendingProposals: number;
  approvedActiveBusinesses: number;
  activeEnrollments: number;
  consents: {
    recordedOrVerified: number;
    verified: number;
    withdrawn: number;
  };
  plans: {
    draft: number;
    submitted: number;
    changesRequested: number;
  };
}

// ─── Donut chart ──────────────────────────────────────────────────────────────

function DonutChart({
  pct,
  size = 100,
  stroke = 14,
  label,
}: {
  pct: number;
  size?: number;
  stroke?: number;
  label: string;
}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.min(1, Math.max(0, pct / 100)));
  const c = size / 2;
  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={c} cy={c} r={r}
          fill="none"
          stroke="var(--color-surface-200)"
          strokeWidth={stroke}
        />
        <circle
          cx={c} cy={c} r={r}
          fill="none"
          stroke="var(--color-brand-500)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 600ms ease" }}
        />
      </svg>
      <span className="absolute text-center pointer-events-none">
        <span className="block text-[18px] font-bold tabular-nums text-text-primary leading-none">
          {label}
        </span>
      </span>
    </div>
  );
}

// ─── KPI card ─────────────────────────────────────────────────────────────────

interface KpiCardProps {
  label: string;
  value: number;
  descriptor: string;
  iconPath: string;
  iconColor: string;
  to?: string;
}

function KpiCard({ label, value, descriptor, iconPath, iconColor, to }: KpiCardProps) {
  const inner = (
    <div className={cn(
      "group relative flex flex-col gap-3 rounded-xl border border-border-light bg-surface p-5",
      "shadow-xs transition-all duration-150",
      to && "hover:shadow-sm hover:border-border-medium cursor-pointer",
    )}>
      {/* Icon */}
      <div className={cn(
        "flex h-9 w-9 items-center justify-center rounded-xl",
        "bg-surface-100 transition-colors duration-150",
        to && "group-hover:bg-surface-200",
      )}>
        <Icon path={iconPath} size={17} className={iconColor} />
      </div>
      {/* Metric */}
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1">
          {label}
        </p>
        <p className="text-[28px] font-bold tabular-nums leading-none text-text-primary">
          {value.toLocaleString("en-IN")}
        </p>
        <p className="mt-1.5 text-[11px] text-text-muted">{descriptor}</p>
      </div>
      {/* Bottom accent for linked cards */}
      {to && (
        <span className="absolute bottom-0 left-5 right-5 h-[2px] rounded-t-full bg-brand-500/0 group-hover:bg-brand-500/40 transition-all duration-200" />
      )}
    </div>
  );
  return to ? <Link to={to}>{inner}</Link> : inner;
}

// ─── Section card wrapper ──────────────────────────────────────────────────────

function SectionCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(
      "rounded-xl border border-border-light bg-surface shadow-xs",
      className,
    )}>
      {children}
    </div>
  );
}

// ─── Card header row ──────────────────────────────────────────────────────────

function CardHeader({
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
        <h2 className="text-[14px] font-semibold text-text-primary leading-tight">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-[11px] text-text-muted">{subtitle}</p>
        )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {badge}
        {action}
      </div>
    </div>
  );
}

// ─── Chip / badge ─────────────────────────────────────────────────────────────

function Chip({
  children,
  variant = "neutral",
}: {
  children: React.ReactNode;
  variant?: "neutral" | "brand" | "warning" | "success" | "danger";
}) {
  const styles: Record<string, string> = {
    neutral: "bg-surface-100 text-text-muted border-border-light",
    brand:   "bg-brand-50 text-brand-700 border-brand-200",
    warning: "bg-warning-50 text-warning-700 border-warning-200",
    success: "bg-success-50 text-success-700 border-success-200",
    danger:  "bg-danger-50 text-danger-700 border-danger-200",
  };
  return (
    <span className={cn(
      "inline-flex items-center rounded-full border px-2.5 py-0.5",
      "text-[10px] font-semibold uppercase tracking-wide",
      styles[variant],
    )}>
      {children}
    </span>
  );
}

// ─── Approval legend row ──────────────────────────────────────────────────────

function LegendRow({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: number | string;
}) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-border-light/60 last:border-0">
      <div className="flex items-center gap-2.5">
        <span
          className="h-2 w-2 rounded-full shrink-0"
          style={{ backgroundColor: color }}
        />
        <span className="text-[12px] text-text-secondary">{label}</span>
      </div>
      <span className="text-[12px] font-semibold tabular-nums text-text-primary">
        {typeof value === "number" ? value.toLocaleString("en-IN") : value}
      </span>
    </div>
  );
}

// ─── Checklist row ────────────────────────────────────────────────────────────

type CheckStatus = "done" | "required" | "empty";

function ChecklistRow({
  label,
  status,
  to,
}: {
  label: string;
  status: CheckStatus;
  to: string;
}) {
  const dotColor: Record<CheckStatus, string> = {
    done:     "bg-success-500",
    required: "bg-warning-500",
    empty:    "bg-surface-300",
  };
  const statusText: Record<CheckStatus, string> = {
    done:     "Done",
    required: "Required",
    empty:    "—",
  };
  const statusColor: Record<CheckStatus, string> = {
    done:     "text-success-600",
    required: "text-warning-600",
    empty:    "text-text-muted",
  };
  return (
    <Link
      to={to}
      className="flex items-center justify-between gap-3 py-2.5 px-4 rounded-lg hover:bg-surface-100 transition-colors duration-150"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className={cn("h-2 w-2 rounded-full shrink-0", dotColor[status])} />
        <span className="text-[12px] text-text-secondary truncate">{label}</span>
      </div>
      <span className={cn("text-[11px] font-semibold shrink-0", statusColor[status])}>
        {statusText[status]}
      </span>
    </Link>
  );
}

// ─── Skeleton loading ─────────────────────────────────────────────────────────

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      {/* header */}
      <div className="space-y-2">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-3 w-72" />
      </div>
      {/* kpi row */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border border-border-light bg-surface p-5 space-y-3">
            <Skeleton className="h-9 w-9 rounded-xl" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-3 w-24" />
          </div>
        ))}
      </div>
      {/* body */}
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3 space-y-5">
          <Skeleton className="rounded-xl h-56" />
          <Skeleton className="rounded-xl h-64" />
        </div>
        <div className="lg:col-span-2 space-y-5">
          <Skeleton className="rounded-xl h-72" />
          <Skeleton className="rounded-xl h-52" />
        </div>
      </div>
    </div>
  );
}

// ─── Horizontal proportion bar ────────────────────────────────────────────────

function PropBar({
  segments,
  total,
}: {
  segments: { label: string; value: number; color: string }[];
  total: number;
}) {
  if (total === 0) return null;
  return (
    <div className="space-y-2.5">
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-200">
        {segments.map((seg) => {
          const pct = (seg.value / total) * 100;
          if (pct <= 0) return null;
          return (
            <div
              key={seg.label}
              title={`${seg.label}: ${seg.value}`}
              className="h-full"
              style={{ width: `${pct}%`, backgroundColor: seg.color }}
            />
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {segments.filter((s) => s.value > 0).map((seg) => (
          <span key={seg.label} className="flex items-center gap-1.5 text-[11px] text-text-muted">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: seg.color }} />
            {seg.label}
            <span className="font-semibold text-text-secondary tabular-nums">
              {seg.value.toLocaleString("en-IN")}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── Ref-forwarded donut container ───────────────────────────────────────────

function ApprovalDonut({
  approved,
  total,
}: {
  approved: number;
  total: number;
}) {
  const pct = total > 0 ? Math.round((approved / total) * 100) : 0;
  return (
    <div className="flex flex-col items-center gap-1">
      <DonutChart pct={pct} size={96} stroke={13} label={`${pct}%`} />
      <p className="text-[11px] text-text-muted text-center mt-1">
        {approved.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")} approved
      </p>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function AdminDashboard() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<Dashboard>("/api/admin/dashboard")
      .then(setData)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <DashboardSkeleton />;
  if (error)   return <ErrorBanner message={error} />;
  if (!data)   return null;

  const { activeAcademicYear: activeYear } = data;

  // ── Derived calculations (unchanged from previous implementation) ──────────
  const unapprovedBusinesses = Math.max(
    0,
    data.registeredBusinesses - data.approvedActiveBusinesses,
  );

  const businessSegments = [
    { label: "Approved",     value: data.approvedActiveBusinesses, color: "var(--color-success-500)" },
    { label: "Not approved", value: unapprovedBusinesses,          color: "var(--color-surface-300)" },
  ];

  const totalPlans = data.plans.draft + data.plans.submitted + data.plans.changesRequested;

  const planSegments = [
    { label: "To review",    value: data.plans.submitted,          color: "var(--color-brand-500)" },
    { label: "Changes req.", value: data.plans.changesRequested,    color: "var(--color-warning-500)" },
    { label: "Draft",        value: data.plans.draft,              color: "var(--color-surface-300)" },
  ];

  const consentRecorded = data.consents.recordedOrVerified - data.consents.verified;

  const checklist: { label: string; status: CheckStatus; to: string }[] = [
    {
      label:  "Academic year",
      status: activeYear !== null ? "done" : "required",
      to:     "/admin/academic-years",
    },
    {
      label:  "Enterprise programs",
      status: data.activePrograms > 0 ? "done" : "empty",
      to:     "/admin/programs",
    },
    {
      label:  "Active enrollments",
      status: data.activeEnrollments > 0 ? "done" : "empty",
      to:     "/admin/programs",
    },
  ];

  const hasConsentData =
    data.consents.recordedOrVerified > 0 || data.consents.withdrawn > 0;

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
            School Management
          </p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
            Institution overview
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            {activeYear
              ? `${activeYear.name} · ${formatDate(activeYear.startDate)} – ${formatDate(activeYear.endDate)}`
              : "A clear view of participation, programs and student businesses."}
          </p>
        </div>

        {/* Right-side context controls */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {/* Academic year chip */}
          <div className="flex items-center gap-1.5 rounded-lg border border-border-light bg-surface px-3 py-1.5 text-[11px] shadow-xs">
            <span className="font-medium text-text-muted">Academic year</span>
            <span className="font-semibold text-text-primary">
              {activeYear ? "Active" : "Not set"}
            </span>
            <Icon path="M19 9l-7 7-7-7" size={11} className="text-text-muted" />
          </div>
          {/* CTA */}
          <Link to="/admin/proposals">
            <Button size="sm" variant="primary" className="gap-1.5">
              View business plans
              <Icon path="M14 5l7 7-7 7" size={12} />
            </Button>
          </Link>
        </div>
      </div>

      {/* ── No active year banner ─────────────────────────────────────────── */}
      {!activeYear && (
        <div className="status-bg-warning flex items-start gap-3 rounded-xl border border-warning-200 px-5 py-4">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-warning-100">
            <Icon
              path="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 002 2v12a2 2 0 002 2z"
              size={14}
              className="text-warning-600"
            />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-warning-800">No active academic year</p>
            <p className="mt-0.5 text-[12px] text-warning-700">
              Create and activate a school year to enable program enrollment.
            </p>
          </div>
          <Link to="/admin/academic-years">
            <button className="shrink-0 flex items-center gap-1.5 rounded-lg border border-warning-300 bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-warning-700 hover:bg-warning-50 transition-colors duration-150">
              Set up academic year
              <Icon path="M14 5l7 7-7 7" size={11} />
            </button>
          </Link>
        </div>
      )}

      {/* ── KPI row — four primary cards ──────────────────────────────────── */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Students"
          value={data.students}
          descriptor="Across the institution"
          iconPath="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"
          iconColor="text-brand-600"
          to="/admin/programs"
        />
        <KpiCard
          label="Teachers"
          value={data.teachers}
          descriptor="Currently assigned"
          iconPath="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z"
          iconColor="text-sky-600"
        />
        <KpiCard
          label="Active programs"
          value={data.activePrograms}
          descriptor="Current academic year"
          iconPath="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
          iconColor="text-success-600"
          to="/admin/programs"
        />
        <KpiCard
          label="Teams"
          value={data.teams}
          descriptor="Across all cohorts"
          iconPath="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0"
          iconColor="text-text-muted"
        />
      </div>

      {/* ── Main two-column layout ────────────────────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-5">

        {/* ── Left column (wider) ──────────────────────────────────────── */}
        <div className="lg:col-span-3 space-y-5">

          {/* Student participation — always present, always empty-stated correctly */}
          <SectionCard>
            <CardHeader
              title="Student participation"
              subtitle="Enrollment and engagement over time"
              badge={<Chip variant="warning">Reporting data required</Chip>}
            />
            <div className="px-5 pb-5">
              {/* Chart placeholder — no time-series endpoint exists */}
              <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-border-medium bg-surface-50">
                <div className="flex flex-col items-center gap-2 text-center px-6">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-100">
                    <Icon
                      path="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                      size={20}
                      className="text-brand-400"
                    />
                  </div>
                  <p className="text-[12px] font-semibold text-text-secondary">
                    No program participation to chart yet
                  </p>
                  <p className="text-[11px] text-text-muted max-w-[220px]">
                    Enrollment trends appear when an active program is running.
                  </p>
                </div>
              </div>
              {/* Legend */}
              <div className="mt-3 flex items-center gap-5">
                <span className="flex items-center gap-1.5 text-[11px] text-text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                  Enrolled students
                </span>
                <span className="flex items-center gap-1.5 text-[11px] text-text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-200" />
                  Active participants
                </span>
              </div>
            </div>
          </SectionCard>

          {/* Business plan oversight */}
          <SectionCard>
            <CardHeader
              title="Business plans"
              subtitle="Visibility into teacher-led reviews"
              badge={
                <Chip variant={data.pendingProposals > 0 ? "brand" : "neutral"}>
                  {data.pendingProposals} Pending
                </Chip>
              }
              action={
                <Link
                  to="/admin/proposals"
                  className="text-[11px] font-semibold text-brand-600 hover:text-brand-700 transition-colors"
                >
                  View all →
                </Link>
              }
            />

            {/* Table header */}
            <div className="border-t border-border-light">
              <div className="grid grid-cols-[1fr_140px_100px_90px] gap-2 px-5 py-2.5 bg-surface-50">
                {["Business / Team", "Program", "Submitted", "Status"].map((h) => (
                  <span key={h} className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                    {h}
                  </span>
                ))}
              </div>
            </div>

            {/* Table body */}
            <div className="border-t border-border-light">
              {totalPlans === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center px-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success-50">
                    <Icon
                      path="M5 13l4 4L19 7"
                      size={18}
                      className="text-success-500"
                    />
                  </div>
                  <p className="text-[12px] font-semibold text-text-secondary">
                    No business plans yet
                  </p>
                  <p className="text-[11px] text-text-muted max-w-[280px]">
                    Submitted plans will appear here for administrative oversight.
                    Reviews remain teacher-led.
                  </p>
                </div>
              ) : (
                <div className="px-5 py-4">
                  <PropBar segments={planSegments} total={totalPlans} />
                  <div className="mt-4 grid grid-cols-3 gap-3">
                    {[
                      { label: "To review", value: data.plans.submitted, bg: "status-bg-brand", color: "text-brand-600" },
                      { label: "Changes req.", value: data.plans.changesRequested, bg: "status-bg-warning", color: "text-warning-600" },
                      { label: "Draft", value: data.plans.draft, bg: "status-bg-muted", color: "text-text-secondary" },
                    ].map(({ label, value, bg, color }) => (
                      <div key={label} className={cn("rounded-lg py-3 text-center", bg)}>
                        <p className={cn("text-[18px] font-bold tabular-nums", color)}>
                          {value.toLocaleString("en-IN")}
                        </p>
                        <p className="mt-0.5 text-[10px] font-medium text-text-muted">{label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Administrative scope callout */}
            <div className="border-t border-border-light mx-5 mt-0 mb-5">
              <div className="mt-4 rounded-lg bg-surface-50 border border-border-light px-4 py-3.5">
                <p className="text-[9px] font-bold uppercase tracking-widest text-text-muted mb-1.5">
                  Administrative Scope
                </p>
                <p className="text-[12px] font-semibold text-text-primary">
                  Institutional visibility, without changing review permissions.
                </p>
                <p className="mt-1 text-[11px] text-text-muted leading-relaxed">
                  Administrators monitor proposal status and school readiness.
                  Assigned teachers retain authority to review and decide business plans.
                </p>
              </div>
            </div>
          </SectionCard>

        </div>

        {/* ── Right column (narrower) ───────────────────────────────────── */}
        <div className="lg:col-span-2 space-y-5">

          {/* Business approval overview */}
          <SectionCard>
            <CardHeader
              title="Business approval overview"
              subtitle="Distribution by approval status"
              badge={<Chip variant="neutral">Overview</Chip>}
            />
            <div className="border-t border-border-light px-5 py-5">
              {data.registeredBusinesses === 0 ? (
                <div className="flex flex-col items-center gap-2 py-4 text-center">
                  <Icon
                    path="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    size={28}
                    className="text-surface-300"
                  />
                  <p className="text-[12px] text-text-muted">No businesses registered</p>
                </div>
              ) : (
                <>
                  <div className="flex justify-center mb-5">
                    <ApprovalDonut
                      approved={data.approvedActiveBusinesses}
                      total={data.registeredBusinesses}
                    />
                  </div>
                  <div className="space-y-0">
                    <LegendRow
                      color="var(--color-success-500)"
                      label="Approved"
                      value={data.approvedActiveBusinesses}
                    />
                    <LegendRow
                      color="var(--color-brand-400)"
                      label="Not yet approved"
                      value={unapprovedBusinesses}
                    />
                    <LegendRow
                      color="var(--color-danger-400)"
                      label="Rejected"
                      value="—"
                    />
                  </div>
                  <div className="mt-3 pt-3 border-t border-border-light flex items-center justify-between">
                    <span className="text-[11px] text-text-muted">Registered businesses</span>
                    <span className="text-[12px] font-bold tabular-nums text-text-primary">
                      {data.registeredBusinesses.toLocaleString("en-IN")}
                    </span>
                  </div>
                  {/* Business status bar */}
                  <div className="mt-4">
                    <PropBar segments={businessSegments} total={data.registeredBusinesses} />
                  </div>
                </>
              )}
            </div>
          </SectionCard>

          {/* Institution setup checklist */}
          <SectionCard>
            <CardHeader
              title="Institution setup checklist"
            />
            <div className="border-t border-border-light px-1 pb-3">
              {checklist.map((item) => (
                <ChecklistRow key={item.label} {...item} />
              ))}
            </div>

            {/* Latest institutional events */}
            <div className="border-t border-border-light px-5 py-4">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-3">
                Latest institutional events
              </p>
              <div className="flex items-start gap-3 py-1">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg status-bg-brand">
                  <Icon
                    path="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                    size={14}
                    className="text-brand-500"
                  />
                </div>
                <div>
                  <p className="text-[12px] font-semibold text-text-secondary">No recent activity</p>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    Events will appear as the school uses BizBloom.
                  </p>
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Guardian consent — separate card */}
          <SectionCard>
            <CardHeader
              title="Guardian consent"
              subtitle="School-wide consent status"
              action={
                <Link
                  to="/admin/consent"
                  className="text-[11px] font-semibold text-brand-600 hover:text-brand-700 transition-colors"
                >
                  Manage →
                </Link>
              }
            />
            <div className="border-t border-border-light px-5 py-5">
              {!hasConsentData ? (
                <div className="flex flex-col items-center gap-2 py-3 text-center">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full status-bg-brand">
                    <Icon
                      path="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                      size={16}
                      className="text-brand-500"
                    />
                  </div>
                  <p className="text-[12px] font-semibold text-text-secondary">No consent records</p>
                  <p className="text-[11px] text-text-muted max-w-[200px]">
                    Records appear after admins record guardian consent.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {[
                    { label: "Verified", value: data.consents.verified, color: "var(--color-success-500)" },
                    { label: "Recorded (pending verification)", value: consentRecorded, color: "var(--color-warning-500)" },
                    { label: "Withdrawn", value: data.consents.withdrawn, color: "var(--color-danger-500)" },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="flex items-center justify-between py-2 border-b border-border-light/60 last:border-0">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                        <span className="text-[12px] text-text-secondary">{label}</span>
                      </div>
                      <span className="text-[12px] font-semibold tabular-nums text-text-primary">
                        {value.toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </SectionCard>

        </div>
      </div>

      {/* Footer note */}
      <p className="text-[10px] text-text-muted text-center pt-2">
        Dashboard · summary metrics use live school counts · time-series reporting is shown as an empty state until verified history is available.
      </p>
    </div>
  );
}
