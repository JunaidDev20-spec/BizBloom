import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { useBusiness } from "../../lib/useBusiness.ts";
import { BusinessSelector } from "../../components/BusinessSelector.tsx";
import { formatDate, formatPaise } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Icon, Skeleton } from "../../components/ui.tsx";

interface ReversalRequest {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "EXECUTED";
  reason: string;
  rejectionReason: string | null;
  requestedAt: string;
  decidedAt: string | null;
  executedAt: string | null;
  business: { id: string; name: string; status: string };
  sale: { id: string; totalPaise: number; status: string; soldAt: string } | null;
  expense: { id: string; title: string; amountPaise: number; status: string } | null;
  reviewedBy: { id: string; name: string } | null;
  reversalExpense: { id: string; title: string } | null;
}

// ─── Local design primitives (Admin Dashboard language) ──────────────────────

function Chip({ children, variant = "neutral" }: { children: React.ReactNode; variant?: "neutral" | "warning" | "success" | "danger" }) {
  const styles: Record<string, string> = {
    neutral: "bg-surface-100 text-text-muted border-border-light",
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

function statusChip(status: string): { variant: "warning" | "success" | "danger" | "neutral"; label: string } {
  const configs: Record<string, { variant: "warning" | "success" | "danger"; label: string }> = {
    PENDING: { variant: "warning", label: "Pending" },
    APPROVED: { variant: "success", label: "Approved" },
    EXECUTED: { variant: "success", label: "Executed" },
    REJECTED: { variant: "danger", label: "Rejected" },
  };
  return configs[status] || { variant: "neutral", label: status };
}

function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border-light bg-surface shadow-xs", className)}>{children}</div>;
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function StudentReversalRequests() {
  const { selectedBusiness } = useBusiness();
  const [requests, setRequests] = useState<ReversalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get<ReversalRequest[]>("/api/reversal-requests")
      .then(setRequests)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-52" />
        </div>
        <Skeleton className="rounded-xl h-48" />
      </div>
    );
  if (error)
    return <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{error}</div>;

  const filteredRequests = selectedBusiness
    ? requests.filter((r) => r.business.id === selectedBusiness.id)
    : requests;

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">My Business</p>
        <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">Reversal Requests</h1>
        <p className="mt-1 text-[13px] text-text-muted">
          Track teacher review of your suspended-business reversal requests
        </p>
      </div>
      <BusinessSelector />

      {filteredRequests.length === 0 ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M3 12a9 9 0 019-9 9 9 0 018 5M3 12l3-3m-3 3 3 3m12 0a9 9 0 01-9 9 9 9 0 01-8-5m12 5 3 3m-3-3-3 3" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No reversal requests</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              When a business is suspended, request a reversal from Transaction History.
            </p>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-5">
          <p className="text-[11px] text-text-muted">
            {filteredRequests.length} request{filteredRequests.length !== 1 ? "s" : ""} · each card shows a reversal request with its status and history.
          </p>
          {filteredRequests.map((r) => {
            const config = statusChip(r.status);
            return (
              <SectionCard key={r.id}>
                {/* Card header */}
                <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                      config.variant === "danger" ? "status-bg-danger" : config.variant === "success" ? "status-bg-success" : "status-bg-warning",
                    )}>
                      <Icon
                        path="M3 12a9 9 0 019-9 9 9 0 018 5M3 12l3-3m-3 3 3 3m12 0a9 9 0 01-9 9 9 9 0 01-8-5m12 5 3 3m-3-3-3 3"
                        size={17}
                        className={config.variant === "danger" ? "text-danger-600" : config.variant === "success" ? "text-success-600" : "text-warning-600"}
                      />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[14px] font-semibold text-text-primary leading-tight truncate">{r.business.name}</h2>
                      <p className="mt-0.5 text-[11px] text-text-muted">
                        {r.sale
                          ? `Sale · ${formatPaise(r.sale.totalPaise)} · ${formatDate(r.sale.soldAt)}`
                          : r.expense
                            ? `Expense · ${r.expense.title} · ${formatPaise(r.expense.amountPaise)}`
                            : "Transaction"}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Chip variant={config.variant}>{config.label}</Chip>
                    <span className="text-[10px] text-text-muted whitespace-nowrap">Requested {formatDate(r.requestedAt)}</span>
                  </div>
                </div>

                {/* Card body */}
                <div className="border-t border-border-light px-5 py-4">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">Reason</p>
                  <p className="text-[12px] text-text-secondary">{r.reason}</p>

                  {r.rejectionReason && (
                    <div className="mt-3 rounded-lg border border-danger-200 bg-danger-50 px-4 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-danger-700 mb-1">Rejection reason</p>
                      <p className="text-[12px] text-danger-700">{r.rejectionReason}</p>
                    </div>
                  )}

                  {r.status === "REJECTED" && (
                    <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-[11px] text-text-muted">
                        You can submit a new request with a corrected reason from Transaction History.
                      </p>
                      <Link to="/student/transactions">
                        <Button size="sm" variant="outline">Submit corrected request</Button>
                      </Link>
                    </div>
                  )}

                  {/* Meta row */}
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-border-light pt-3">
                    {r.reviewedBy && (
                      <span className="text-[11px] text-text-muted">Reviewed by {r.reviewedBy.name}</span>
                    )}
                    {r.decidedAt && <span className="text-[11px] text-text-muted">Reviewed {formatDate(r.decidedAt)}</span>}
                    {r.executedAt && <span className="text-[11px] text-text-muted">Executed {formatDate(r.executedAt)}</span>}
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
