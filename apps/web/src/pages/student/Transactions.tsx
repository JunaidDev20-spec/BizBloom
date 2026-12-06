import { useState, useEffect } from "react";
import { api } from "../../lib/api.ts";
import { useBusiness } from "../../lib/useBusiness.ts";
import { BusinessSelector } from "../../components/BusinessSelector.tsx";
import { generateIdempotencyKey } from "../../lib/idempotency.ts";
import { formatPaise, formatDate } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Textarea, Toast, Icon, Skeleton, Badge } from "../../components/ui.tsx";

interface TxnItem {
  id: string; type: string; amount: number; date: string;
  description: string; actor: string; status: string;
}
interface Pagination { page: number; limit: number; total: number; totalPages: number }

const PAGE_SIZE = 20;

interface ActionState {
  id: string;
  kind: "sale" | "expense";
  mode: "direct" | "request";
  reason: string;
  saving: boolean;
  error: string;
}

function txnConfig(type: string) {
  const configs: Record<string, { color: "green" | "red" | "blue" | "yellow"; label: string }> = {
    SALE: { color: "green", label: "Sale" },
    EXPENSE: { color: "blue", label: "Expense" },
    SALE_REVERSAL: { color: "red", label: "Sale Reversal" },
    EXPENSE_REVERSAL: { color: "red", label: "Expense Reversal" },
    SALE_REVERSAL_REQUEST: { color: "yellow", label: "Reversal Request" },
    EXPENSE_REVERSAL_REQUEST: { color: "yellow", label: "Reversal Request" },
  };
  return configs[type] || { color: "green" as const, label: type.replace("_", " ") };
}

function statusConfig(s: string) {
  const configs: Record<string, { color: "green" | "red" | "slate"; label: string }> = {
    COMPLETED: { color: "green", label: "Completed" },
    ACTIVE: { color: "green", label: "Active" },
    REVERSED: { color: "red", label: "Reversed" },
  };
  return configs[s] || { color: "slate" as const, label: s };
}

function actionModeFor(businessStatus: string): "direct" | "request" | null {
  if (businessStatus === "APPROVED") return "direct";
  if (businessStatus === "SUSPENDED") return "request";
  return null;
}

function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border-light bg-surface shadow-xs", className)}>{children}</div>;
}

function Chip({ children, variant = "neutral" }: { children: React.ReactNode; variant?: "neutral" | "success" | "danger" }) {
  const styles: Record<string, string> = {
    neutral: "bg-surface-100 text-text-muted border-border-light",
    success: "bg-success-50 text-success-700 border-success-200",
    danger:  "bg-danger-50 text-danger-700 border-danger-200",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", styles[variant])}>
      {children}
    </span>
  );
}

export default function Transactions() {
  const { selectedBusiness: business, loading: businessLoading, error: businessError } = useBusiness();
  const [items, setItems] = useState<TxnItem[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [action, setAction] = useState<ActionState | null>(null);
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => { setPage(1); }, [business?.id]);

  useEffect(() => {
    if (!business) return;
    setLoading(true);
    api.get<{ items: TxnItem[]; pagination: Pagination }>(
      `/api/businesses/${business.id}/transactions?page=${page}&limit=${PAGE_SIZE}`,
    )
      .then(({ items: txns, pagination: pg }) => {
        setItems(txns);
        setPagination(pg);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [business, page, refresh]);

  if (businessLoading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-52" />
        </div>
        <Skeleton className="rounded-xl h-64" />
      </div>
    );
  if (businessError || error)
    return (
      <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">
        {businessError || error}
      </div>
    );

  const header = (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">My Business</p>
        <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">Transaction History</h1>
        <p className="mt-1 text-[13px] text-text-muted">{business ? business.name : "Sales, expenses and reversals."}</p>
      </div>
      {business && (
        <Chip variant={business.status === "SUSPENDED" ? "danger" : business.status === "APPROVED" ? "success" : "neutral"}>
          {business.status}
        </Chip>
      )}
    </div>
  );

  if (!business)
    return (
      <div className="space-y-6 pb-8">
        {header}
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No business found</p>
          </div>
        </SectionCard>
      </div>
    );

  const mode = actionModeFor(business.status);

  const submitAction = async () => {
    if (!action) return;
    if (action.mode === "request" && !action.reason.trim()) {
      setAction({ ...action, error: "A reason is required" });
      return;
    }
    setAction({ ...action, saving: true, error: "" });
    try {
      const collection = action.kind === "sale" ? "sales" : "expenses";
      const path = action.mode === "request"
        ? `/api/${collection}/${action.id}/reversal-requests`
        : `/api/${collection}/${action.id}/reverse`;
      const body = action.mode === "request"
        ? { reason: action.reason.trim() }
        : { reversalNote: action.reason.trim() || undefined };
      await api.post(path, body, generateIdempotencyKey());
      setNotice(action.mode === "request" ? "Reversal request submitted" : "Reversal completed");
      setAction(null);
      setRefresh((n) => n + 1);
    } catch (err) {
      setAction((prev) =>
        prev ? { ...prev, saving: false, error: err instanceof Error ? err.message : "Failed" } : null,
      );
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {header}
      <BusinessSelector />

      {business.status === "SUSPENDED" && (
        <div className="status-bg-danger flex items-start gap-3 rounded-xl border border-danger-200 px-5 py-4">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-danger-100">
            <Icon path="M5 12H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M5 12V7a2 2 0 012-2h10a2 2 0 012 2v5" size={14} className="text-danger-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-danger-700">Business suspended</p>
            <p className="mt-0.5 text-[12px] text-danger-600">
              New sales, expenses and stock-ins are blocked. Completed transactions remain available and eligible team members can request a teacher-approved reversal.
            </p>
          </div>
        </div>
      )}

      {action && (
        <SectionCard>
          <div className="px-5 pt-5 pb-4">
            <h2 className="text-[14px] font-semibold text-text-primary leading-tight">
              {action.mode === "request" ? "Request reversal" : "Reverse transaction"}
            </h2>
          </div>
          <div className="border-t border-border-light px-5 py-4 bg-surface-50 rounded-b-xl space-y-3">
            <Textarea
              label={action.mode === "request" ? "Reason (required)" : "Reversal note (optional)"}
              value={action.reason}
              onChange={(e) => setAction({ ...action, reason: e.target.value })}
              rows={3}
              error={action.error}
              placeholder={action.mode === "request" ? "Explain why this transaction should be reversed..." : "Optional note..."}
            />
            <div className="mt-1 flex gap-2">
              <Button
                variant={action.mode === "request" ? "primary" : "danger"}
                disabled={action.saving || (action.mode === "request" && !action.reason.trim())}
                onClick={() => void submitAction()}
              >
                {action.saving ? "Submitting…" : action.mode === "request" ? "Submit Request" : "Confirm Reversal"}
              </Button>
              <Button variant="secondary" onClick={() => setAction(null)}>Cancel</Button>
            </div>
          </div>
        </SectionCard>
      )}

      {loading ? (
        <Skeleton className="rounded-xl h-64" />
      ) : items.length === 0 ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No transactions yet</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">Sales and expenses will appear here.</p>
          </div>
        </SectionCard>
      ) : (
        <SectionCard>
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
            <div>
              <h2 className="text-[14px] font-semibold text-text-primary leading-tight">
                {items.length} Transaction{items.length !== 1 ? "s" : ""}
              </h2>
              <p className="mt-0.5 text-[11px] text-text-muted">
                {pagination ? `Showing page ${page} of ${pagination.totalPages}` : ""}
              </p>
            </div>
          </div>
          <div className="border-t border-border-light">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-surface-50">
                    {[
                      { h: "Date", align: "" },
                      { h: "Type", align: "" },
                      { h: "Description", align: "" },
                      { h: "Amount", align: "text-right" },
                      { h: "By", align: "" },
                      { h: "Status", align: "" },
                      { h: "Actions", align: "text-right" },
                    ].map(({ h, align }) => (
                      <th key={h} className={cn("border-b border-border-light px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted whitespace-nowrap", align)}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((t) => {
                    const config = txnConfig(t.type);
                    const statusCfg = statusConfig(t.status);
                    const canAct =
                      (t.type === "SALE" && t.status === "COMPLETED") ||
                      (t.type === "EXPENSE" && t.status === "ACTIVE");
                    const kind: "sale" | "expense" | null =
                      t.type === "SALE" ? "sale" : t.type === "EXPENSE" ? "expense" : null;
                    return (
                      <tr key={t.id} className="border-b border-border-light last:border-0 hover:bg-surface-50 transition-colors duration-150">
                        <td className="px-4 py-3 text-[12px] text-text-secondary whitespace-nowrap">{formatDate(t.date)}</td>
                        <td className="px-4 py-3"><Badge color={config.color} variant="dot">{config.label}</Badge></td>
                        <td className="px-4 py-3 text-[12px] text-text-secondary max-w-[240px]">{t.description}</td>
                        <td className="px-4 py-3 text-[12px] font-semibold tabular-nums text-text-primary text-right">{formatPaise(t.amount)}</td>
                        <td className="px-4 py-3 text-[12px] text-text-secondary whitespace-nowrap">{t.actor}</td>
                        <td className="px-4 py-3"><Badge color={statusCfg.color} variant="dot">{statusCfg.label}</Badge></td>
                        <td className="px-4 py-3 text-right">
                          {canAct && kind && mode && (
                            <Button
                              size="sm"
                              variant={mode === "request" ? "primary" : "outline"}
                              onClick={() =>
                                setAction({ id: t.id, kind, mode, reason: "", saving: false, error: "" })
                              }
                            >
                              {mode === "request" ? "Request Reversal" : "Reverse"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="border-t border-border-light flex items-center justify-between px-5 py-4">
              <p className="text-[11px] text-text-muted">
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, pagination.total)} of {pagination.total}
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button size="sm" variant="outline" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {notice && <Toast message={notice} onClose={() => setNotice("")} />}
    </div>
  );
}
