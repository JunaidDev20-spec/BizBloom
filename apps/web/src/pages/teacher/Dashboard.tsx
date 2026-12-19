import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Icon, Skeleton } from "../../components/ui.tsx";

// ── API types ─────────────────────────────────────────────────────────────────

interface Business {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  team: { name: string; cohort: { name: string } };
}

interface Cohort {
  id: string;
  name: string;
  _count: { teams: number; members: number };
}

interface Program {
  id: string;
  name: string;
  status: string;
  academicYear: { name: string };
  _count: { enrollments: number; businessPlans: number };
}

// ── Design primitives ─────────────────────────────────────────────────────────

function PageHead({
  breadcrumb,
  title,
  description,
  action,
}: {
  breadcrumb: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
          {breadcrumb}
        </p>
        <h1
          className="text-[26px] font-bold leading-tight tracking-tight"
          style={{ color: "var(--color-bb-forest)" }}
        >
          {title}
        </h1>
        <p className="mt-1 text-[13px] text-text-muted">{description}</p>
      </div>
      {action && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap">{action}</div>
      )}
    </div>
  );
}

function SectionCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border bg-white shadow-xs",
        className,
      )}
      style={{ borderColor: "var(--color-border-light)" }}
    >
      {children}
    </div>
  );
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
        <h2
          className="text-[14px] font-semibold leading-tight"
          style={{ color: "var(--color-bb-forest)" }}
        >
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

// Status chip — uses Biznovia green tokens for active/pending states
function Chip({
  children,
  variant = "neutral",
}: {
  children: React.ReactNode;
  variant?: "neutral" | "mint" | "warning" | "success" | "danger" | "sky";
}) {
  const styles: Record<string, React.CSSProperties> = {
    neutral: {
      backgroundColor: "var(--color-surface-100)",
      color:            "var(--color-text-muted)",
      borderColor:      "var(--color-border-light)",
    },
    mint: {
      backgroundColor: "rgba(46,200,151,0.12)",
      color:            "var(--color-bb-emerald)",
      borderColor:      "rgba(46,200,151,0.30)",
    },
    warning: {
      backgroundColor: "var(--color-warning-50)",
      color:            "var(--color-warning-700)",
      borderColor:      "var(--color-warning-200)",
    },
    success: {
      backgroundColor: "var(--color-success-50)",
      color:            "var(--color-success-700)",
      borderColor:      "var(--color-success-200)",
    },
    danger: {
      backgroundColor: "var(--color-danger-50)",
      color:            "var(--color-danger-700)",
      borderColor:      "var(--color-danger-200)",
    },
    sky: {
      backgroundColor: "var(--color-sky-50)",
      color:            "var(--color-sky-700)",
      borderColor:      "var(--color-sky-200)",
    },
  };
  return (
    <span
      className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
      style={styles[variant]}
    >
      {children}
    </span>
  );
}

// KPI stat card
interface KpiCardProps {
  label: string;
  value: number;
  descriptor: string;
  iconPath: string;
  iconBg: string;   // inline bg colour
  iconColor: string; // inline text colour
  to?: string;
}

function KpiCard({ label, value, descriptor, iconPath, iconBg, iconColor, to }: KpiCardProps) {
  const inner = (
    <div
      className={cn(
        "group relative flex flex-col gap-3 rounded-xl border bg-white p-5",
        "shadow-xs transition-all duration-150",
        to && "hover:shadow-sm cursor-pointer",
      )}
      style={{ borderColor: "var(--color-border-light)" }}
    >
      {/* Icon badge */}
      <div
        className="flex h-9 w-9 items-center justify-center rounded-xl"
        style={{ backgroundColor: iconBg }}
      >
        <Icon path={iconPath} size={17} style={{ color: iconColor } as React.CSSProperties} />
      </div>

      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1">
          {label}
        </p>
        <p
          className="text-[28px] font-bold tabular-nums leading-none"
          style={{ color: "var(--color-bb-forest)" }}
        >
          {value.toLocaleString("en-IN")}
        </p>
        <p className="mt-1.5 text-[11px] text-text-muted">{descriptor}</p>
      </div>

      {/* Hover accent bar */}
      {to && (
        <span
          className="absolute bottom-0 left-5 right-5 h-[2px] rounded-t-full transition-all duration-200 opacity-0 group-hover:opacity-100"
          style={{ backgroundColor: "var(--color-bb-mint)" }}
        />
      )}
    </div>
  );
  return to ? <Link to={to}>{inner}</Link> : inner;
}

function EmptyBlock({
  iconPath,
  iconBg,
  iconColor,
  title,
  description,
}: {
  iconPath: string;
  iconBg: string;
  iconColor: string;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center px-5">
      <div
        className="flex h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: iconBg }}
      >
        <Icon path={iconPath} size={18} style={{ color: iconColor } as React.CSSProperties} />
      </div>
      <p className="text-[12px] font-semibold text-text-secondary">{title}</p>
      <p className="text-[11px] text-text-muted max-w-[280px]">{description}</p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-3 w-72" />
      </div>
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-xl border bg-white p-5 space-y-3"
            style={{ borderColor: "var(--color-border-light)" }}
          >
            <Skeleton className="h-9 w-9 rounded-xl" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-3 w-24" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3 space-y-5">
          <Skeleton className="rounded-xl h-56" />
        </div>
        <div className="lg:col-span-2 space-y-5">
          <Skeleton className="rounded-xl h-48" />
          <Skeleton className="rounded-xl h-48" />
        </div>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function TeacherDashboard() {
  const [cohorts, setCohorts]   = useState<Cohort[]>([]);
  const [pending, setPending]   = useState<Business[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState("");

  useEffect(() => {
    Promise.all([
      api.get<Cohort[]>("/api/cohorts"),
      api.get<Business[]>("/api/teacher/businesses/pending"),
      api.get<Program[]>("/api/programs"),
    ])
      .then(([c, p, prog]) => {
        setCohorts(c);
        setPending(p);
        setPrograms(prog);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <DashboardSkeleton />;
  if (error)
    return (
      <div className="rounded-lg border px-4 py-3 text-sm"
        style={{
          backgroundColor: "var(--color-danger-50)",
          borderColor:     "var(--color-danger-200)",
          color:           "var(--color-danger-700)",
        }}
      >
        {error}
      </div>
    );

  const totalTeams    = cohorts.reduce((s, c) => s + c._count.teams, 0);
  const totalStudents = cohorts.reduce((s, c) => s + c._count.members, 0);

  // ── Action centre items ───────────────────────────────────────────────────
  const actionCentre = [
    {
      title:     "Business approvals",
      desc:      "Review pending business registrations",
      to:        "/teacher/approvals",
      iconPath:  "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z",
      iconBg:    "rgba(46,200,151,0.12)",
      iconColor: "var(--color-bb-emerald)",
      count:     pending.length,
    },
    {
      title:     "Reversal requests",
      desc:      "Review student requests with an audit trail",
      to:        "/teacher/reversal-requests",
      iconPath:  "M3 12a9 9 0 019-9 9 9 0 018 5M3 12l3-3m-3 3 3 3m12 0a9 9 0 01-9 9 9 9 0 01-8-5m12 5 3 3m-3-3-3 3",
      iconBg:    "var(--color-warning-50)",
      iconColor: "var(--color-warning-600)",
      count:     undefined,
    },
  ];

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <PageHead
        breadcrumb="Teaching Workspace"
        title="Teaching overview"
        description="Track your assigned programs, student teams and review responsibilities."
        action={
          <>
            {/* Program scope selector */}
            <div
              className="flex items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-[11px] shadow-xs"
              style={{ borderColor: "var(--color-border-light)" }}
            >
              <span className="font-medium text-text-muted">Program scope</span>
              <span
                className="font-semibold"
                style={{ color: "var(--color-bb-forest)" }}
              >
                Assigned only
              </span>
              <Icon
                path="M19 9l-7 7-7-7"
                size={11}
                className="text-text-muted"
              />
            </div>

            {/* Primary action */}
            <Link to="/teacher/programs">
              <Button
                size="sm"
                className="gap-1.5 text-white"
                style={{
                  backgroundColor: "var(--color-bb-emerald)",
                  borderColor:     "var(--color-bb-emerald)",
                } as React.CSSProperties}
              >
                View my programs
                <Icon path="M14 5l7 7-7 7" size={12} />
              </Button>
            </Link>
          </>
        }
      />

      {/* ── Scoped-workspace banner ───────────────────────────────────────── */}
      <div
        className="flex items-start gap-3 rounded-xl border px-5 py-4"
        style={{
          backgroundColor: "rgba(46,200,151,0.08)",
          borderColor:     "rgba(46,200,151,0.28)",
        }}
      >
        <div
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: "rgba(46,200,151,0.18)" }}
        >
          <Icon
            path="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v2M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v2M12 18h.01M16 16v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6"
            size={14}
            style={{ color: "var(--color-bb-emerald)" } as React.CSSProperties}
          />
        </div>
        <div className="flex-1 min-w-0">
          <p
            className="text-[13px] font-semibold"
            style={{ color: "var(--color-bb-emerald)" }}
          >
            Your teaching workspace is scoped to your assigned programs.
          </p>
          <p className="mt-0.5 text-[12px] text-text-muted">
            Student records, consent and business reviews are shown only where you have program access.
          </p>
        </div>
      </div>

      {/* ── KPI row ──────────────────────────────────────────────────────── */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Assigned Programs"
          value={programs.length}
          descriptor="Assigned by your school"
          iconPath="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
          iconBg="rgba(46,200,151,0.12)"
          iconColor="var(--color-bb-emerald)"
          to="/teacher/programs"
        />
        <KpiCard
          label="Cohorts & Teams"
          value={totalTeams}
          descriptor="Teams across your cohorts"
          iconPath="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0"
          iconBg="var(--color-sky-50)"
          iconColor="var(--color-sky-600)"
          to="/teacher/cohorts"
        />
        <KpiCard
          label="Students"
          value={totalStudents}
          descriptor="Across assigned cohorts"
          iconPath="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"
          iconBg="var(--color-success-50)"
          iconColor="var(--color-success-600)"
          to="/teacher/cohorts"
        />
        <KpiCard
          label="Plans to Review"
          value={pending.length}
          descriptor="Businesses awaiting review"
          iconPath="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
          iconBg="var(--color-warning-50)"
          iconColor="var(--color-warning-600)"
          to="/teacher/approvals"
        />
      </div>

      {/* ── Main two-column layout ────────────────────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-5">

        {/* Left column */}
        <div className="lg:col-span-3 space-y-5">

          {/* ── Business plan reviews ──────────────────────────────────── */}
          <SectionCard>
            <CardHead
              title="Business plan reviews"
              subtitle="Submitted plans from your assigned programs"
              badge={
                <Chip variant={pending.length > 0 ? "warning" : "neutral"}>
                  {pending.length} Pending
                </Chip>
              }
              action={
                <Link
                  to="/teacher/approvals"
                  className="text-[11px] font-semibold transition-colors"
                  style={{ color: "var(--color-bb-emerald)" }}
                >
                  Open full queue →
                </Link>
              }
            />
            <div
              className="border-t px-5 pb-5"
              style={{ borderColor: "var(--color-border-light)" }}
            >
              {pending.length === 0 ? (
                <EmptyBlock
                  iconPath="M5 13l4 4L19 7"
                  iconBg="var(--color-success-50)"
                  iconColor="var(--color-success-600)"
                  title="Your review queue is empty"
                  description="When students submit a business in an assigned program, you can review, approve, request changes or reject it with feedback."
                />
              ) : (
                <div
                  className="divide-y"
                  style={{ borderColor: "var(--color-border-light)" }}
                >
                  {pending.slice(0, 5).map((b) => (
                    <Link
                      key={b.id}
                      to="/teacher/approvals"
                      className="flex items-center justify-between gap-3 py-3 rounded-lg hover:bg-surface-50 transition-colors duration-150"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                          style={{ backgroundColor: "rgba(46,200,151,0.10)" }}
                        >
                          <Icon
                            path="M9 12h6m-6 4h6m-6-8h6M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2z"
                            size={13}
                            style={{ color: "var(--color-bb-emerald)" } as React.CSSProperties}
                          />
                        </div>
                        <div className="min-w-0">
                          <p
                            className="text-[12px] font-semibold truncate"
                            style={{ color: "var(--color-bb-forest)" }}
                          >
                            {b.name}
                          </p>
                          <p className="text-[11px] text-text-muted truncate">
                            {b.team.name} · {b.team.cohort.name} · {formatDate(b.createdAt)}
                          </p>
                        </div>
                      </div>
                      <Chip variant="warning">Needs review</Chip>
                    </Link>
                  ))}
                  {pending.length > 5 && (
                    <Link
                      to="/teacher/approvals"
                      className="block py-2.5 text-center text-[11px] font-semibold transition-colors"
                      style={{ color: "var(--color-bb-emerald)" }}
                    >
                      View all {pending.length} pending businesses →
                    </Link>
                  )}
                </div>
              )}
            </div>
          </SectionCard>

          {/* ── My programs ───────────────────────────────────────────── */}
          <SectionCard>
            <CardHead
              title="My programs"
              subtitle="Programs assigned by your school"
              badge={<Chip variant="neutral">Assignments</Chip>}
              action={
                <Link
                  to="/teacher/programs"
                  className="text-[11px] font-semibold transition-colors"
                  style={{ color: "var(--color-bb-emerald)" }}
                >
                  View all →
                </Link>
              }
            />
            <div
              className="border-t px-5 pb-5"
              style={{ borderColor: "var(--color-border-light)" }}
            >
              {programs.length === 0 ? (
                <EmptyBlock
                  iconPath="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
                  iconBg="rgba(46,200,151,0.10)"
                  iconColor="var(--color-bb-emerald)"
                  title="No assigned programs to show"
                  description="Your assigned enterprise programs will appear here when available. Program access is managed by your school admin."
                />
              ) : (
                <div className="divide-y" style={{ borderColor: "var(--color-border-light)" }}>
                  {programs.slice(0, 4).map((p) => (
                    <Link
                      key={p.id}
                      to="/teacher/programs"
                      className="flex items-center justify-between gap-3 py-3 hover:bg-surface-50 transition-colors duration-150"
                    >
                      <div className="min-w-0">
                        <p
                          className="text-[12px] font-semibold truncate"
                          style={{ color: "var(--color-bb-forest)" }}
                        >
                          {p.name}
                        </p>
                        <p className="text-[11px] text-text-muted truncate">
                          {p.academicYear.name} · {p._count.enrollments} enrolled · {p._count.businessPlans} plan{p._count.businessPlans !== 1 ? "s" : ""}
                        </p>
                      </div>
                      <Chip variant={p.status === "ACTIVE" ? "success" : "neutral"}>
                        {p.status}
                      </Chip>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </SectionCard>
        </div>

        {/* Right column */}
        <div className="lg:col-span-2 space-y-5">

          {/* ── Action centre ─────────────────────────────────────────── */}
          <SectionCard>
            <CardHead
              title="Action centre"
              subtitle="Your operational items in one place"
              badge={<Chip variant="mint">{actionCentre.length} workflows</Chip>}
            />
            <div
              className="border-t px-5 py-2"
              style={{ borderColor: "var(--color-border-light)" }}
            >
              {actionCentre.map((item) => (
                <Link
                  key={item.title}
                  to={item.to}
                  className="flex items-center justify-between gap-3 py-3 border-b last:border-0 rounded-lg hover:bg-surface-50 transition-colors duration-150"
                  style={{ borderColor: "rgba(228,226,216,0.6)" }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: item.iconBg }}
                    >
                      <Icon
                        path={item.iconPath}
                        size={14}
                        style={{ color: item.iconColor } as React.CSSProperties}
                      />
                    </div>
                    <div className="min-w-0">
                      <p
                        className="text-[12px] font-semibold"
                        style={{ color: "var(--color-bb-forest)" }}
                      >
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-text-muted">{item.desc}</p>
                    </div>
                  </div>
                  <span
                    className="text-[11px] font-semibold shrink-0"
                    style={{ color: "var(--color-bb-emerald)" }}
                  >
                    Open{" "}
                    <Icon
                      path="M14 5l7 7-7 7"
                      size={10}
                      className="inline ml-0.5"
                    />
                  </span>
                </Link>
              ))}
            </div>
          </SectionCard>

          {/* ── Cohorts & teams ───────────────────────────────────────── */}
          <SectionCard>
            <CardHead
              title="Cohorts & teams"
              subtitle="Student groups you oversee"
              badge={<Chip variant="neutral">Cohorts</Chip>}
              action={
                <Link
                  to="/teacher/cohorts"
                  className="text-[11px] font-semibold transition-colors"
                  style={{ color: "var(--color-bb-emerald)" }}
                >
                  Manage →
                </Link>
              }
            />
            <div
              className="border-t px-5 pb-5"
              style={{ borderColor: "var(--color-border-light)" }}
            >
              {cohorts.length === 0 ? (
                <EmptyBlock
                  iconPath="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"
                  iconBg="var(--color-sky-50)"
                  iconColor="var(--color-sky-600)"
                  title="No cohorts to show yet"
                  description="Create a cohort, organize teams and invite students to get started."
                />
              ) : (
                <div className="divide-y" style={{ borderColor: "rgba(228,226,216,0.6)" }}>
                  {cohorts.slice(0, 4).map((c) => (
                    <div key={c.id} className="flex items-center justify-between py-2.5">
                      <span className="text-[12px] text-text-secondary truncate">
                        {c.name}
                      </span>
                      <span
                        className="text-[11px] font-semibold tabular-nums shrink-0"
                        style={{ color: "var(--color-bb-forest)" }}
                      >
                        {c._count.teams} team{c._count.teams !== 1 ? "s" : ""} · {c._count.members} member{c._count.members !== 1 ? "s" : ""}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </SectionCard>

          {/* ── Recent activity ───────────────────────────────────────── */}
          <SectionCard>
            <CardHead
              title="Recent teaching activity"
              subtitle="Latest events in your assigned programs"
              badge={<Chip variant="neutral">Activity</Chip>}
            />
            <div
              className="border-t px-5 py-4"
              style={{ borderColor: "var(--color-border-light)" }}
            >
              <div className="flex items-start gap-3 py-1">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                  style={{ backgroundColor: "rgba(46,200,151,0.10)" }}
                >
                  <Icon
                    path="M13 10V3L4 14h7v7l9-11h-7z"
                    size={14}
                    style={{ color: "var(--color-bb-emerald)" } as React.CSSProperties}
                  />
                </div>
                <div>
                  <p className="text-[12px] font-semibold text-text-secondary">
                    No recent activity
                  </p>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    Student submissions, approvals and cohort updates will appear here.
                  </p>
                </div>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Footer note */}
      <p className="text-[10px] text-text-muted text-center pt-2">
        Teacher dashboard · summary metrics use live program counts · access and actions follow assigned-program permissions.
      </p>
    </div>
  );
}
