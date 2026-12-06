import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Icon, Skeleton } from "../../components/ui.tsx";

interface Program {
  id: string;
  name: string;
  status: string;
  startDate: string;
  endDate: string;
  academicYear: { id: string; name: string };
  _count: { enrollments: number; businessPlans: number };
}

function statusChip(status: string): { variant: "success" | "warning" | "neutral" | "sky"; label: string } {
  const configs: Record<string, { variant: "success" | "warning" | "neutral" | "sky"; label: string }> = {
    ACTIVE: { variant: "success", label: "Active" },
    DRAFT: { variant: "warning", label: "Draft" },
    COMPLETED: { variant: "sky", label: "Completed" },
    ARCHIVED: { variant: "neutral", label: "Archived" },
  };
  return configs[status] || { variant: "neutral", label: status };
}

function Chip({ children, variant = "neutral" }: { children: React.ReactNode; variant?: "neutral" | "brand" | "warning" | "success" | "danger" | "sky" }) {
  const styles: Record<string, string> = {
    neutral: "bg-surface-100 text-text-muted border-border-light",
    brand:   "bg-brand-50 text-brand-700 border-brand-200",
    warning: "bg-warning-50 text-warning-700 border-warning-200",
    success: "bg-success-50 text-success-700 border-success-200",
    danger:  "bg-danger-50 text-danger-700 border-danger-200",
    sky:     "bg-sky-50 text-sky-700 border-sky-200",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", styles[variant])}>
      {children}
    </span>
  );
}

export default function TeacherPrograms() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get<Program[]>("/api/programs")
      .then(setPrograms)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-52" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="rounded-xl h-44" />)}
        </div>
      </div>
    );
  if (error)
    return (
      <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{error}</div>
    );

  const totalEnrollments = programs.reduce((s, p) => s + p._count.enrollments, 0);
  const totalPlans = programs.reduce((s, p) => s + p._count.businessPlans, 0);

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
            Teaching Workspace
          </p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
            My Programs
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            Enterprise programs assigned to you for the current academic year.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5 rounded-lg border border-border-light bg-surface px-3 py-1.5 text-[11px] shadow-xs">
            <span className="font-medium text-text-muted">Enrolled</span>
            <span className="font-semibold text-text-primary">{totalEnrollments.toLocaleString("en-IN")}</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-border-light bg-surface px-3 py-1.5 text-[11px] shadow-xs">
            <span className="font-medium text-text-muted">Plans</span>
            <span className="font-semibold text-text-primary">{totalPlans.toLocaleString("en-IN")}</span>
          </div>
        </div>
      </div>

      {programs.length === 0 ? (
        <div className="rounded-xl border border-border-light bg-surface shadow-xs">
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon
                path="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                size={22}
                className="text-brand-500"
              />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No assigned programs</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              An administrator must assign you to an enterprise program before you can review business plans or manage cohorts.
            </p>
            <Link to="/teacher" className="mt-2">
              <Button variant="secondary" size="sm">Back to overview</Button>
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p className="text-[11px] text-text-muted">
            {programs.length} program{programs.length !== 1 ? "s" : ""} assigned · {totalEnrollments} enrolled · {totalPlans} business plan{totalPlans !== 1 ? "s" : ""}
          </p>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {programs.map((program) => {
              const config = statusChip(program.status);
              return (
                <div
                  key={program.id}
                  className={cn(
                    "group flex flex-col rounded-xl border border-border-light bg-surface shadow-xs",
                    "transition-all duration-150 hover:shadow-sm hover:border-border-medium",
                  )}
                >
                  {/* Card header */}
                  <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-100 transition-colors duration-150 group-hover:bg-surface-200">
                        <Icon
                          path="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                          size={17}
                          className="text-brand-600"
                        />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-[14px] font-semibold text-text-primary leading-tight truncate">
                          {program.name}
                        </h2>
                        <p className="mt-0.5 text-[11px] text-text-muted truncate">
                          {program.academicYear.name}
                        </p>
                      </div>
                    </div>
                    <Chip variant={config.variant}>{config.label}</Chip>
                  </div>

                  {/* Card body */}
                  <div className="border-t border-border-light px-5 py-4 flex-1">
                    <p className="text-[11px] text-text-muted">
                      {formatDate(program.startDate)} – {formatDate(program.endDate)}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div className="rounded-lg bg-surface-50 border border-border-light py-2.5 text-center">
                        <p className="text-[18px] font-bold tabular-nums leading-none text-text-primary">
                          {program._count.enrollments.toLocaleString("en-IN")}
                        </p>
                        <p className="mt-1 text-[10px] font-medium text-text-muted">Enrolled</p>
                      </div>
                      <div className="rounded-lg status-bg-brand py-2.5 text-center">
                        <p className="text-[18px] font-bold tabular-nums leading-none text-brand-600">
                          {program._count.businessPlans.toLocaleString("en-IN")}
                        </p>
                        <p className="mt-1 text-[10px] font-medium text-text-muted">Plans</p>
                      </div>
                    </div>
                  </div>

                  {/* Card footer */}
                  <div className="px-5 pb-5">
                    <Link to="/teacher/business-plans" className="block">
                      <Button size="sm" variant="outline" className="w-full gap-1.5">
                        <Icon path="M9 12h6m-6 4h6m-6-8h6M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2z" size={13} />
                        Review Business Plans
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
