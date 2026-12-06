import { useEffect, useState } from "react";
import { api } from "../../lib/api.ts";
import { formatDate, formatPaise } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import {
  Button, Textarea, Skeleton,
} from "../../components/ui.tsx";

interface Plan {
  id: string;
  name: string;
  description: string | null;
  productOrService: string;
  targetCustomers: string;
  problemNeed: string;
  valueProposition: string;
  estimatedInvestmentPaise: number | null;
  expectedSellingPricePaise: number | null;
  estimatedCostPaise: number | null;
  expectedRevenuePaise: number | null;
  objectives: string;
  teamResponsibilities: string;
  status: "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "REJECTED";
  submittedAt: string | null;
  reviewedAt: string | null;
  feedback: string | null;
  program: { id: string; name: string };
  student: { id: string; name: string; username: string };
  reviewedBy: { name: string } | null;
}

// ─── Local design primitives (Admin Dashboard language) ──────────────────────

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

function statusChip(status: string): { variant: "neutral" | "brand" | "warning" | "success" | "danger" | "sky"; label: string } {
  const configs: Record<string, { variant: "success" | "brand" | "danger" | "warning" | "neutral"; label: string }> = {
    APPROVED: { variant: "success", label: "Approved" },
    SUBMITTED: { variant: "brand", label: "Submitted" },
    CHANGES_REQUESTED: { variant: "warning", label: "Changes Requested" },
    REJECTED: { variant: "danger", label: "Rejected" },
    DRAFT: { variant: "neutral", label: "Draft" },
  };
  return configs[status] || { variant: "neutral" as const, label: status };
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
  value: number;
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
        <p className={cn("text-[28px] font-bold tabular-nums leading-none", valueClass)}>
          {value.toLocaleString("en-IN")}
        </p>
        <p className="mt-1.5 text-[11px] text-text-muted">{descriptor}</p>
      </div>
    </div>
  );
}

function Icon({ path, size, className }: { path: string; size: number; className: string }) {
  return (
    <svg
      className={cn("shrink-0", className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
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

// ─── Main component ───────────────────────────────────────────────────────────

export default function TeacherBusinessPlans() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Plan | null>(null);
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = () => {
    api.get<Plan[]>("/api/business-plans")
      .then(setPlans)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const review = async (decision: "APPROVE" | "REJECT" | "REQUEST_CHANGES") => {
    if (!selected) return;
    if ((decision === "REJECT" || decision === "REQUEST_CHANGES") && !feedback.trim()) {
      setFeedbackError("Feedback is required when rejecting or requesting changes.");
      return;
    }
    setFeedbackError("");
    setSaving(true); setError("");
    try {
      await api.post(`/api/business-plans/${selected.id}/review`, {
        decision,
        feedback: feedback.trim() || undefined,
      });
      setSelected(null); setFeedback(""); setFeedbackError(""); load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to review plan");
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-56" />
        </div>
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="rounded-xl h-36" />)}
        </div>
        <Skeleton className="rounded-xl h-64" />
      </div>
    );

  const stats = {
    total: plans.length,
    submitted: plans.filter((p) => p.status === "SUBMITTED").length,
    approved: plans.filter((p) => p.status === "APPROVED").length,
    changes: plans.filter((p) => p.status === "CHANGES_REQUESTED").length,
  };

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
            Teaching Workspace
          </p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
            Business plans
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            Review submitted plans for your assigned programs — {stats.submitted} awaiting your decision.
          </p>
        </div>
        <Chip variant={stats.submitted > 0 ? "brand" : "neutral"}>{stats.submitted} under review</Chip>
      </div>

      {error && (
        <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700" role="alert">
          {error}
        </div>
      )}

      {/* ── KPI row ───────────────────────────────────────────────────────── */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total plans" value={stats.total} descriptor="Across assigned programs"
          iconPath="M9 12h6m-6 4h6m-6-8h6M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2z"
          iconColor="text-text-muted" bgClass="bg-surface-100" valueClass="text-text-primary" />
        <KpiCard label="Under review" value={stats.submitted} descriptor="Awaiting your decision"
          iconPath="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
          iconColor="text-brand-600" bgClass="status-bg-brand" valueClass="text-brand-600" />
        <KpiCard label="Approved" value={stats.approved} descriptor="Ready to operate"
          iconPath="M5 13l4 4L19 7"
          iconColor="text-success-600" bgClass="status-bg-success" valueClass="text-success-600" />
        <KpiCard label="Changes requested" value={stats.changes} descriptor="Returned for revision"
          iconPath="M3 4v16m4-8h10m-4-4l4 4-4 4"
          iconColor="text-warning-600" bgClass="status-bg-warning" valueClass="text-warning-600" />
      </div>

      {/* ── Review queue table ───────────────────────────────────────────── */}
      {plans.length === 0 ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M9 12h6m-6 4h6m-6-8h6M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2z" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No business plans</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              Submitted plans for your assigned programs will appear here.
            </p>
          </div>
        </SectionCard>
      ) : (
        <SectionCard>
          <CardHead
            title="Review queue"
            subtitle={`${plans.length} plan${plans.length !== 1 ? "s" : ""} tracked`}
          />
          <div className="border-t border-border-light">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-surface-50">
                    {["Business", "Program", "Student", "Status", "Submitted", "Action"].map((h, i) => (
                      <th key={h} className={cn(
                        "border-b border-border-light px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted",
                        (i === 4 || i === 5) && "text-right",
                      )}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {plans.map((plan) => {
                    const config = statusChip(plan.status);
                    return (
                      <tr
                        key={plan.id}
                        className={cn(
                          "border-b border-border-light hover:bg-surface-50 transition-colors duration-150",
                          selected?.id === plan.id && "bg-surface-50",
                        )}
                      >
                        <td className="px-4 py-3">
                          <span className="text-[12px] font-semibold text-text-primary">{plan.name}</span>
                          <div className="text-[11px] text-text-muted">
                            {plan.estimatedInvestmentPaise != null ? formatPaise(plan.estimatedInvestmentPaise) : "—"} investment
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[12px] text-text-secondary">{plan.program.name}</td>
                        <td className="px-4 py-3">
                          <span className="text-[12px] font-medium text-text-primary">{plan.student.name}</span>
                          <div className="text-[11px] text-text-muted">@{plan.student.username}</div>
                        </td>
                        <td className="px-4 py-3"><Chip variant={config.variant}>{config.label}</Chip></td>
                        <td className="px-4 py-3 text-[12px] text-text-secondary text-right">
                          {plan.submittedAt ? formatDate(plan.submittedAt) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => { setSelected(plan); setFeedback(""); setFeedbackError(""); }}
                          >
                            Review
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </SectionCard>
      )}

      {/* ── Plan detail panel ─────────────────────────────────────────────── */}
      {selected && (
        <SectionCard>
          <CardHead
            title={selected.name}
            subtitle={`${selected.student.name} · ${selected.program.name}`}
            badge={<Chip variant={statusChip(selected.status).variant}>{statusChip(selected.status).label}</Chip>}
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => { setSelected(null); setFeedback(""); setFeedbackError(""); }}
              >
                Close
              </Button>
            }
          />
          <div className="border-t border-border-light px-5 py-5">
            <div className="grid gap-4 md:grid-cols-2">
              {[
                { label: "Product / service", value: selected.productOrService },
                { label: "Target customers", value: selected.targetCustomers },
                { label: "Problem / need", value: selected.problemNeed },
                { label: "Value proposition", value: selected.valueProposition },
              ].map((f) => (
                <div key={f.label}>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1">{f.label}</p>
                  <p className="text-[12px] text-text-primary">{f.value}</p>
                </div>
              ))}
              <div className="md:col-span-2">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1">Objectives</p>
                <p className="text-[12px] text-text-primary">{selected.objectives}</p>
              </div>
              <div className="md:col-span-2">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1">Team responsibilities</p>
                <p className="text-[12px] text-text-primary">{selected.teamResponsibilities}</p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: "Investment", value: selected.estimatedInvestmentPaise },
                { label: "Selling price", value: selected.expectedSellingPricePaise },
                { label: "Estimated costs", value: selected.estimatedCostPaise },
                { label: "Expected revenue", value: selected.expectedRevenuePaise },
              ].map((m) => (
                <div key={m.label} className="rounded-lg bg-surface-50 border border-border-light py-3 px-3 text-center">
                  <p className="text-[16px] font-bold tabular-nums text-text-primary">
                    {m.value != null ? formatPaise(m.value) : "—"}
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-text-muted">{m.label}</p>
                </div>
              ))}
            </div>

            {selected.feedback && (
              <div className="mt-4 rounded-lg bg-surface-50 border border-border-light px-4 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1">Previous feedback</p>
                <p className="text-[12px] text-text-secondary">{selected.feedback}</p>
              </div>
            )}

            {selected.status === "SUBMITTED" ? (
              <div className="mt-5 border-t border-border-light pt-4 space-y-3">
                <Textarea
                  label="Feedback (required for rejection or changes)"
                  value={feedback}
                  onChange={(e) => { setFeedback(e.target.value); setFeedbackError(""); }}
                  rows={3}
                  error={feedbackError}
                  placeholder="Provide guidance for the team..."
                />
                <div className="flex gap-2 flex-wrap">
                  <Button onClick={() => void review("APPROVE")} disabled={saving}>Approve</Button>
                  <Button variant="outline" onClick={() => void review("REQUEST_CHANGES")} disabled={saving}>Request changes</Button>
                  <Button variant="danger" onClick={() => void review("REJECT")} disabled={saving}>Reject</Button>
                </div>
              </div>
            ) : (
              <div className="mt-5 border-t border-border-light pt-3 flex items-center justify-between">
                <span className="text-[11px] text-text-muted">
                  {selected.reviewedBy ? `Reviewed by ${selected.reviewedBy.name}` : ""}
                </span>
              </div>
            )}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
