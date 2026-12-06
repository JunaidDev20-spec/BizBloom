import { useState, useEffect } from "react";
import { api } from "../../lib/api.ts";
import { generateIdempotencyKey } from "../../lib/idempotency.ts";
import { formatDate, formatPaise } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Textarea, Skeleton, Icon } from "../../components/ui.tsx";

interface SaleDetails {
  id: string;
  totalPaise: number;
  soldAt: string;
  soldBy: { name: string } | null;
  items: Array<{ quantity: number; product: { name: string } }>;
}

interface ExpenseDetails {
  id: string;
  title: string;
  category: string;
  amountPaise: number;
  incurredAt: string;
  createdBy: { name: string } | null;
}

interface ReversalRequest {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "EXECUTED";
  reason: string;
  rejectionReason: string | null;
  requestedAt: string;
  decidedAt: string | null;
  executedAt: string | null;
  business: { id: string; name: string; status: string };
  requestedBy: { id: string; name: string; username: string };
  reviewedBy: { id: string; name: string } | null;
  sale: SaleDetails | null;
  expense: ExpenseDetails | null;
}

interface ActionState {
  id: string;
  kind: "approve" | "reject";
  reason: string;
  saving: boolean;
  error: string;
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

function statusChip(status: string): { variant: "warning" | "success" | "danger" | "brand" | "neutral"; label: string } {
  const configs: Record<string, { variant: "warning" | "success" | "danger"; label: string }> = {
    PENDING: { variant: "warning", label: "Pending" },
    APPROVED: { variant: "success", label: "Approved" },
    EXECUTED: { variant: "success", label: "Executed" },
    REJECTED: { variant: "danger", label: "Rejected" },
  };
  return configs[status] || { variant: "brand" as const, label: status };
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

function originalKey(r: ReversalRequest): string {
  return r.sale ? `sale:${r.sale.id}` : r.expense ? `expense:${r.expense.id}` : `request:${r.id}`;
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function TeacherReversalRequests() {
  const [requests, setRequests] = useState<ReversalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [action, setAction] = useState<ActionState | null>(null);
  const [notice, setNotice] = useState("");

  const load = () => {
    setLoading(true);
    api.get<ReversalRequest[]>("/api/reversal-requests")
      .then(setRequests)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async () => {
    if (!action) return;
    if (action.kind === "reject" && !action.reason.trim()) {
      setAction({ ...action, error: "A rejection reason is required" });
      return;
    }

    setAction({ ...action, saving: true, error: "" });
    try {
      const path = `/api/reversal-requests/${action.id}/${action.kind}`;
      const body = action.kind === "reject" ? { reason: action.reason.trim() } : {};
      await api.post(path, body, generateIdempotencyKey());
      setNotice(action.kind === "approve" ? "Reversal approved and executed" : "Reversal request rejected");
      setAction(null);
      load();
    } catch (err) {
      setAction((prev) =>
        prev ? { ...prev, saving: false, error: err instanceof Error ? err.message : "Failed" } : null,
      );
    }
  };

  const groups = Object.values(
    requests.reduce<Record<string, { latest: ReversalRequest; history: ReversalRequest[] }>>((acc, r) => {
      const key = originalKey(r);
      const existing = acc[key];
      if (!existing) {
        acc[key] = { latest: r, history: [r] };
      } else {
        existing.history.push(r);
        if (new Date(r.requestedAt).getTime() > new Date(existing.latest.requestedAt).getTime()) {
          existing.latest = r;
        }
      }
      return acc;
    }, {}),
  ).sort((a, b) => new Date(b.latest.requestedAt).getTime() - new Date(a.latest.requestedAt).getTime());

  const pendingCount = requests.filter((r) => r.status === "PENDING").length;

  if (loading && requests.length === 0)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-56" />
        </div>
        <Skeleton className="rounded-xl h-64" />
      </div>
    );
  if (error)
    return (
      <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{error}</div>
    );

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
            Teaching Workspace
          </p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
            Reversal Requests
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            {pendingCount} pending · {groups.length} original transaction{groups.length === 1 ? "" : "s"} with reversal history
          </p>
        </div>
        <Chip variant={pendingCount > 0 ? "brand" : "neutral"}>{pendingCount} pending</Chip>
      </div>

      {notice && (
        <div className="status-bg-success rounded-xl border border-success-200 px-4 py-3 text-sm text-success-700" role="status">
          {notice}
        </div>
      )}

      {/* ── Inline action panel ─────────────────────────────────────────── */}
      {action && (
        <SectionCard>
          <CardHead
            title={action.kind === "approve" ? "Confirm approval" : "Reject reversal request"}
            subtitle={
              action.kind === "approve"
                ? "Approval executes the reversal immediately and cannot be undone from this screen."
                : "A rejection reason is required. No financial records will change."
            }
          />
          <div className="border-t border-border-light px-5 py-4 space-y-3 bg-surface-50 rounded-b-xl">
            {action.kind === "reject" && (
              <Textarea
                label="Rejection reason (required)"
                value={action.reason}
                onChange={(e) => setAction({ ...action, reason: e.target.value })}
                rows={3}
                placeholder="Explain why the reversal is not approved..."
              />
            )}
            {action.error && <p className="text-[11px] text-danger-600">{action.error}</p>}
            <div className="flex gap-2">
              <Button
                variant={action.kind === "approve" ? "primary" : "danger"}
                disabled={action.saving || (action.kind === "reject" && !action.reason.trim())}
                onClick={() => void submit()}
              >
                {action.saving
                  ? "Submitting…"
                  : action.kind === "approve"
                    ? "Confirm Approve"
                    : "Confirm Reject"}
              </Button>
              <Button variant="secondary" onClick={() => setAction(null)}>Cancel</Button>
            </div>
          </div>
        </SectionCard>
      )}

      {/* ── Grouped history ─────────────────────────────────────────────── */}
      {groups.length === 0 ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M3 12a9 9 0 019-9 9 9 0 018 5M3 12l3-3m-3 3 3 3m12 0a9 9 0 01-9 9 9 9 0 01-8-5m12 5 3 3m-3-3-3 3" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No reversal requests</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              Requests from suspended businesses will appear here with their full history.
            </p>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => {
            const latest = group.latest;
            const pending = latest.status === "PENDING" ? latest : null;
            const config = statusChip(latest.status);
            return (
              <SectionCard key={originalKey(latest)}>
                {/* Group header */}
                <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <h2 className="text-[14px] font-semibold text-text-primary leading-tight">{latest.business.name}</h2>
                      <Chip variant={config.variant}>{config.label}</Chip>
                      {group.history.length > 1 && (
                        <Chip>{group.history.length} requests</Chip>
                      )}
                    </div>
                    <p className="text-[11px] text-text-muted">
                      Latest request by {latest.requestedBy.name} ({latest.requestedBy.username}) · {formatDate(latest.requestedAt)}
                    </p>
                  </div>
                  {pending && (
                    <div className="flex gap-2 shrink-0">
                      <Button
                        size="sm"
                        onClick={() =>
                          setAction({ id: pending.id, kind: "approve", reason: "", saving: false, error: "" })
                        }
                        disabled={action?.id === pending.id}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          setAction({ id: pending.id, kind: "reject", reason: "", saving: false, error: "" })
                        }
                        disabled={action?.id === pending.id}
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>

                {/* Original transaction summary */}
                <div className="border-t border-border-light px-5 py-4">
                  <div className="rounded-lg bg-surface-50 border border-border-light p-4">
                    {latest.sale ? (
                      <>
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">Sale</p>
                        <p className="text-[12px] font-semibold text-text-primary">
                          {formatPaise(latest.sale.totalPaise)} · {formatDate(latest.sale.soldAt)}
                          {latest.sale.soldBy ? ` · ${latest.sale.soldBy.name}` : ""}
                        </p>
                        <p className="mt-1 text-[11px] text-text-muted">
                          {latest.sale.items.map((i) => `${i.product.name} ×${i.quantity}`).join(", ")}
                        </p>
                      </>
                    ) : latest.expense ? (
                      <>
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">Expense</p>
                        <p className="text-[12px] font-semibold text-text-primary">
                          {latest.expense.title} · {formatPaise(latest.expense.amountPaise)} · {latest.expense.category}
                        </p>
                        <p className="mt-1 text-[11px] text-text-muted">
                          {formatDate(latest.expense.incurredAt)}
                          {latest.expense.createdBy ? ` · ${latest.expense.createdBy.name}` : ""}
                        </p>
                      </>
                    ) : null}
                  </div>
                </div>

                {/* Request history table */}
                <div className="border-t border-border-light px-5 py-4">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-3">
                    Request history
                  </p>
                  <div className="rounded-lg border border-border-light overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="bg-surface-50">
                            {["Requested", "Status", "Student", "Reason", "Reviewed By", "Decision Date", "Rejection Reason"].map((h) => (
                              <th key={h} className="border-b border-border-light px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted text-left whitespace-nowrap">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {group.history
                            .slice()
                            .sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime())
                            .map((r) => {
                              const cfg = statusChip(r.status);
                              return (
                                <tr key={r.id} className="border-b border-border-light last:border-0 hover:bg-surface-50 transition-colors duration-150">
                                  <td className="px-4 py-3 text-[12px] text-text-secondary whitespace-nowrap">{formatDate(r.requestedAt)}</td>
                                  <td className="px-4 py-3"><Chip variant={cfg.variant}>{cfg.label}</Chip></td>
                                  <td className="px-4 py-3 text-[12px] text-text-secondary">{r.requestedBy.name}</td>
                                  <td className="px-4 py-3 text-[12px] text-text-secondary max-w-[200px]">{r.reason}</td>
                                  <td className="px-4 py-3 text-[12px] text-text-secondary">{r.reviewedBy?.name ?? "—"}</td>
                                  <td className="px-4 py-3 text-[12px] text-text-secondary whitespace-nowrap">{r.decidedAt ? formatDate(r.decidedAt) : "—"}</td>
                                  <td className="px-4 py-3 text-[12px] text-danger-600 max-w-[200px]">{r.rejectionReason ?? "—"}</td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </SectionCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
