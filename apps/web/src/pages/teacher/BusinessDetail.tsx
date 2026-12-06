import { useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { generateIdempotencyKey } from "../../lib/idempotency.ts";
import { formatPaise, formatDate, formatDateTime } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import {
  Button, Textarea, Toast, Skeleton, Icon,
} from "../../components/ui.tsx";

type Tab = "summary" | "products" | "sales" | "expenses" | "transactions" | "audit";

interface Business {
  id: string; name: string; description: string | null; status: string;
  team: { name: string; cohort: { name: string } };
  statusEvents: Array<{ id: string; event: string; note: string | null; createdAt: string }>;
}
interface Product {
  id: string; name: string; sku: string | null; unit: string; isActive: boolean;
  inventoryBalance: { quantityOnHand: number; averageUnitCostPaise: number } | null;
}
interface SaleItem { quantity: number; revenuePaise: number; cogsPaise: number; product: { name: string } }
interface Sale { id: string; totalPaise: number; status: string; soldAt: string; soldBy: { name: string }; items: SaleItem[] }
interface Expense { id: string; title: string; category: string; amountPaise: number; status: string; incurredAt: string; createdBy: { name: string } }
interface Summary { revenue: number; cogs: number; grossProfit: number; operatingExpenses: number; netProfit: number; inventoryQuantity: number; inventoryValue: number; salesCount: number; expensesCount: number }
interface TxnItem { id: string; type: string; amount: number; date: string; description: string; actor: string; status: string }
interface Transactions { items: TxnItem[]; pagination: { page: number; limit: number; total: number; totalPages: number } }
interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: { id: string; name: string; username: string; role: string } | null;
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

function statusChip(s: string): "warning" | "success" | "danger" | "neutral" {
  if (s === "PENDING") return "warning";
  if (s === "APPROVED" || s === "COMPLETED" || s === "ACTIVE") return "success";
  if (s === "REJECTED" || s === "REVERSED" || s === "SUSPENDED") return "danger";
  return "neutral";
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
  iconPath,
  iconColor,
  bgClass,
  valueClass,
}: {
  label: string;
  value: string | number;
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
        <p className={cn("text-[22px] font-bold tabular-nums leading-none", valueClass)}>
          {typeof value === "number" ? value.toLocaleString("en-IN") : value}
        </p>
      </div>
    </div>
  );
}

function DataTable({ headers, children }: { headers: Array<{ h: string; align?: "left" | "right" }>; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border-light overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-surface-50">
              {headers.map(({ h, align }) => (
                <th key={h} className={cn(
                  "border-b border-border-light px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted whitespace-nowrap",
                  align === "right" ? "text-right" : "text-left",
                )}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}

function TdCell({ children, align }: { children?: React.ReactNode; align?: "left" | "right" }) {
  return (
    <td className={cn(
      "border-b border-border-light px-4 py-3 text-[12px] text-text-secondary last:border-0",
      align === "right" && "text-right",
    )}>
      {children}
    </td>
  );
}

function EmptyBlock({ iconPath, title, description, tone = "brand" }: { iconPath: string; title: string; description: string; tone?: "brand" | "success" }) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-center px-5">
      <div className={cn(
        "flex h-12 w-12 items-center justify-center rounded-full",
        tone === "brand" ? "status-bg-brand" : "status-bg-success",
      )}>
        <Icon path={iconPath} size={22} className={tone === "brand" ? "text-brand-500" : "text-success-500"} />
      </div>
      <p className="text-[13px] font-semibold text-text-secondary">{title}</p>
      <p className="text-[11px] text-text-muted max-w-[300px]">{description}</p>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function TeacherBusinessDetail() {
  const { id: businessId } = useParams<{ id: string }>();
  const [business, setBusiness] = useState<Business | null>(null);
  const [tab, setTab] = useState<Tab>("summary");
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [txns, setTxns] = useState<Transactions | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [txnPage, setTxnPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [tabLoading, setTabLoading] = useState(false);
  const [error, setError] = useState("");
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState("");
  const [suspendError, setSuspendError] = useState("");
  const [suspending, setSuspending] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!businessId) return;
    api.get<Business>(`/api/businesses/${businessId}`)
      .then(setBusiness)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [businessId]);

  const loadTab = useCallback(async (t: Tab) => {
    if (!businessId) return;
    setTabLoading(true);
    try {
      if (t === "products") setProducts(await api.get<Product[]>(`/api/businesses/${businessId}/products`));
      else if (t === "sales") setSales(await api.get<Sale[]>(`/api/businesses/${businessId}/sales`));
      else if (t === "expenses") setExpenses(await api.get<Expense[]>(`/api/businesses/${businessId}/expenses`));
      else if (t === "summary") setSummary(await api.get<Summary>(`/api/businesses/${businessId}/summary`));
      else if (t === "transactions") setTxns(await api.get<Transactions>(`/api/businesses/${businessId}/transactions?page=${txnPage}&limit=20`));
      else if (t === "audit") setAuditLogs(await api.get<AuditLog[]>(`/api/teacher/businesses/${businessId}/audit-logs`));
    } catch {
      // Tab data is best-effort; keep the previous panel visible.
    }
    finally { setTabLoading(false); }
  }, [businessId, txnPage]);

  useEffect(() => {
    const timer = setTimeout(() => { void loadTab(tab); }, 0);
    return () => clearTimeout(timer);
  }, [tab, loadTab]);

  const suspendBusiness = async () => {
    if (!businessId) return;
    if (!suspendReason.trim()) {
      setSuspendError("A suspension reason is required");
      return;
    }
    setSuspending(true);
    setSuspendError("");
    try {
      const updated = await api.post<Business>(
        `/api/teacher/businesses/${businessId}/suspend`,
        { reason: suspendReason.trim() },
        generateIdempotencyKey(),
      );
      setBusiness(updated);
      setSuspendOpen(false);
      setSuspendReason("");
      setNotice("Business suspended");
      void loadTab(tab);
    } catch (err) {
      setSuspendError(err instanceof Error ? err.message : "Failed to suspend business");
    } finally {
      setSuspending(false);
    }
  };

  if (loading)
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
    return <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{error}</div>;
  if (!business)
    return <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">Business not found</div>;

  const tabs: { key: Tab; label: string }[] = [
    { key: "summary", label: "Summary" },
    { key: "products", label: "Products" },
    { key: "sales", label: "Sales" },
    { key: "expenses", label: "Expenses" },
    { key: "transactions", label: "Transactions" },
    { key: "audit", label: "Audit Log" },
  ];
  const latestSuspension = business.statusEvents.find((e) => e.event === "SUSPENDED");

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
            Teaching Workspace
          </p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
            {business.name}
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            {business.team.name} · {business.team.cohort.name}
            {business.description ? ` · ${business.description}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Chip variant={statusChip(business.status)}>{business.status}</Chip>
          {business.status === "APPROVED" && (
            <Button variant="danger" size="sm" onClick={() => setSuspendOpen(true)}>Suspend Business</Button>
          )}
        </div>
      </div>

      {/* ── Suspended banner ────────────────────────────────────────────── */}
      {business.status === "SUSPENDED" && (
        <div className="status-bg-danger flex items-start gap-3 rounded-xl border border-danger-200 px-5 py-4">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-danger-100">
            <Icon path="M5 12H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M5 12V7a2 2 0 012-2h10a2 2 0 012 2v5" size={14} className="text-danger-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-danger-700">Business suspended</p>
            <p className="mt-0.5 text-[12px] text-danger-600">
              New sales, expenses and stock-ins are blocked. Historical financial information remains available, and teachers can review reversal requests.
            </p>
            {latestSuspension && (
              <div className="mt-2 text-[11px] text-danger-600 border-t border-danger-200 pt-2">
                <p>Reason: {latestSuspension.note ?? "—"}</p>
                <p className="mt-0.5">Suspended {formatDateTime(latestSuspension.createdAt)}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Suspend form ────────────────────────────────────────────────── */}
      {suspendOpen && (
        <SectionCard>
          <CardHead
            title="Suspend business"
            subtitle="Suspension blocks new sales, expenses and stock-ins. Existing financial history remains accessible. A reason is required."
          />
          <div className="border-t border-border-light px-5 py-4 bg-surface-50 rounded-b-xl space-y-3">
            <Textarea
              label="Suspension reason (required)"
              value={suspendReason}
              onChange={(e) => { setSuspendReason(e.target.value); setSuspendError(""); }}
              rows={3}
              error={suspendError}
              placeholder="Explain why this business is being suspended..."
            />
            <div className="flex gap-2">
              <Button
                variant="danger"
                disabled={suspending || !suspendReason.trim()}
                onClick={() => void suspendBusiness()}
              >
                {suspending ? "Suspending…" : "Confirm Suspension"}
              </Button>
              <Button variant="secondary" onClick={() => setSuspendOpen(false)}>Cancel</Button>
            </div>
          </div>
        </SectionCard>
      )}

      {/* ── Tabs ────────────────────────────────────────────────────────── */}
      <div className="flex overflow-x-auto border-b border-border-light" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => { if (t.key !== tab) { setTabLoading(true); setTab(t.key); } }}
            className={cn(
              "px-5 py-3 text-sm font-medium whitespace-nowrap transition-colors border-b-2 -mb-px",
              tab === t.key
                ? "border-brand-600 text-brand-600"
                : "border-transparent text-text-muted hover:text-text-primary hover:border-border-medium",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tabLoading ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="rounded-xl h-32" />)}
          </div>
        </div>
      ) : (
        <>
          {/* Summary */}
          {tab === "summary" && summary && (
            <div className="grid gap-4 md:grid-cols-4">
              <KpiCard label="Revenue" value={formatPaise(summary.revenue)} iconPath="M13 9V3m6 6V3M3 12h18" iconColor="text-brand-600" bgClass="status-bg-brand" valueClass="text-brand-600" />
              <KpiCard label="COGS" value={formatPaise(summary.cogs)} iconPath="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4" iconColor="text-text-muted" bgClass="bg-surface-100" valueClass="text-text-primary" />
              <KpiCard label="Gross Profit" value={formatPaise(summary.grossProfit)} iconPath="M13 10V3L4 14h7v7l9-11h-7z" iconColor={summary.grossProfit >= 0 ? "text-success-600" : "text-danger-600"} bgClass={summary.grossProfit >= 0 ? "status-bg-success" : "status-bg-danger"} valueClass={summary.grossProfit >= 0 ? "text-success-600" : "text-danger-600"} />
              <KpiCard label="Operating Expenses" value={formatPaise(summary.operatingExpenses)} iconPath="M17 9l2 2m0 0l2 2m-2-2l-2 2m2-2V5a2 2 0 00-2-2H5a2 2 0 002 2v14a2 2 0 002 2h12a2 2 0 002-2v-3" iconColor="text-danger-600" bgClass="status-bg-danger" valueClass="text-danger-600" />
              <KpiCard label="Net Profit" value={formatPaise(summary.netProfit)} iconPath="M9 19v-6a2 2 0 00-2-2H5a2 2 0 002 2v6a2 2 0 002 2h2a2 2 0 002-2z" iconColor={summary.netProfit >= 0 ? "text-success-600" : "text-danger-600"} bgClass={summary.netProfit >= 0 ? "status-bg-success" : "status-bg-danger"} valueClass={summary.netProfit >= 0 ? "text-success-600" : "text-danger-600"} />
              <KpiCard label="Inventory Qty" value={summary.inventoryQuantity} iconPath="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4" iconColor="text-text-muted" bgClass="bg-surface-100" valueClass="text-text-primary" />
              <KpiCard label="Inventory Value" value={formatPaise(summary.inventoryValue)} iconPath="M13 9V3m6 6V3M3 12h18" iconColor="text-brand-600" bgClass="status-bg-brand" valueClass="text-brand-600" />
              <KpiCard label="Sales / Expenses" value={`${summary.salesCount} / ${summary.expensesCount}`} iconPath="M9 2H4a2 2 0 00-2 2v12a2 2 0 002 2h5" iconColor="text-sky-600" bgClass="status-bg-sky" valueClass="text-text-primary" />
            </div>
          )}

          {/* Products */}
          {tab === "products" && (
            products.length === 0 ? (
              <SectionCard>
                <EmptyBlock iconPath="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4" title="No products" description="Add products through the business dashboard." />
              </SectionCard>
            ) : (
              <DataTable headers={[{ h: "Name" }, { h: "SKU" }, { h: "Unit" }, { h: "Status" }, { h: "Qty", align: "right" }, { h: "Avg Cost", align: "right" }]}>
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-50 transition-colors duration-150">
                    <TdCell><span className="font-semibold text-text-primary">{p.name}</span></TdCell>
                    <TdCell>{p.sku ?? "—"}</TdCell>
                    <TdCell>{p.unit}</TdCell>
                    <TdCell><Chip variant={p.isActive ? "success" : "neutral"}>{p.isActive ? "Active" : "Inactive"}</Chip></TdCell>
                    <TdCell align="right">{p.inventoryBalance?.quantityOnHand ?? 0}</TdCell>
                    <TdCell align="right">{p.inventoryBalance ? formatPaise(p.inventoryBalance.averageUnitCostPaise) : "—"}</TdCell>
                  </tr>
                ))}
              </DataTable>
            )
          )}

          {/* Sales */}
          {tab === "sales" && (
            sales.length === 0 ? (
              <SectionCard>
                <EmptyBlock iconPath="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5" title="No sales recorded" description="Sales appear here once students record them." />
              </SectionCard>
            ) : (
              <DataTable headers={[{ h: "Date" }, { h: "Items" }, { h: "Total", align: "right" }, { h: "By" }, { h: "Status" }]}>
                {sales.map((s) => (
                  <tr key={s.id} className="hover:bg-surface-50 transition-colors duration-150">
                    <TdCell>{formatDateTime(s.soldAt)}</TdCell>
                    <TdCell><span className="text-[11px]">{s.items.map((i) => `${i.product.name} ×${i.quantity}`).join(", ")}</span></TdCell>
                    <TdCell align="right"><span className="font-semibold tabular-nums text-text-primary">{formatPaise(s.totalPaise)}</span></TdCell>
                    <TdCell>{s.soldBy?.name ?? "—"}</TdCell>
                    <TdCell><Chip variant={statusChip(s.status)}>{s.status}</Chip></TdCell>
                  </tr>
                ))}
              </DataTable>
            )
          )}

          {/* Expenses */}
          {tab === "expenses" && (
            expenses.length === 0 ? (
              <SectionCard>
                <EmptyBlock iconPath="M17 9l2 2m0 0l2 2m-2-2l-2 2m2-2V5a2 2 0 00-2-2H5a2 2 0 002 2v14a2 2 0 002 2h12a2 2 0 002-2v-3" title="No expenses recorded" description="Expenses appear here once students record them." />
              </SectionCard>
            ) : (
              <DataTable headers={[{ h: "Date" }, { h: "Title" }, { h: "Category" }, { h: "Amount", align: "right" }, { h: "By" }, { h: "Status" }]}>
                {expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-surface-50 transition-colors duration-150">
                    <TdCell>{formatDate(e.incurredAt)}</TdCell>
                    <TdCell><span className="font-semibold text-text-primary">{e.title}</span></TdCell>
                    <TdCell>{e.category}</TdCell>
                    <TdCell align="right"><span className="tabular-nums">{formatPaise(e.amountPaise)}</span></TdCell>
                    <TdCell>{e.createdBy?.name ?? "—"}</TdCell>
                    <TdCell><Chip variant={statusChip(e.status)}>{e.status}</Chip></TdCell>
                  </tr>
                ))}
              </DataTable>
            )
          )}

          {/* Transactions */}
          {tab === "transactions" && (
            !txns || txns.items.length === 0 ? (
              <SectionCard>
                <EmptyBlock iconPath="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" title="No transactions" description="Transactions appear as sales, expenses and reversals are recorded." />
              </SectionCard>
            ) : (
              <div className="space-y-4">
                <DataTable headers={[{ h: "Date" }, { h: "Type" }, { h: "Description" }, { h: "Amount", align: "right" }, { h: "By" }, { h: "Status" }]}>
                  {txns.items.map((t) => (
                    <tr key={t.id} className="hover:bg-surface-50 transition-colors duration-150">
                      <TdCell>{formatDate(t.date)}</TdCell>
                      <TdCell><Chip variant={t.type.includes("REVERSAL") ? "danger" : t.type === "SALE" ? "success" : "brand"}>{t.type.replace("_", " ")}</Chip></TdCell>
                      <TdCell>{t.description}</TdCell>
                      <TdCell align="right"><span className="font-semibold tabular-nums text-text-primary">{formatPaise(t.amount)}</span></TdCell>
                      <TdCell>{t.actor}</TdCell>
                      <TdCell><Chip variant={statusChip(t.status)}>{t.status}</Chip></TdCell>
                    </tr>
                  ))}
                </DataTable>
                {txns.pagination.totalPages > 1 && (
                  <div className="flex items-center justify-between px-1">
                    <p className="text-[11px] text-text-muted">Page {txns.pagination.page} of {txns.pagination.totalPages}</p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" disabled={txnPage === 1} onClick={() => { setTabLoading(true); setTxnPage((p) => p - 1); }}>Previous</Button>
                      <Button size="sm" variant="outline" disabled={txnPage >= txns.pagination.totalPages} onClick={() => { setTabLoading(true); setTxnPage((p) => p + 1); }}>Next</Button>
                    </div>
                  </div>
                )}
              </div>
            )
          )}

          {/* Audit log */}
          {tab === "audit" && (
            auditLogs.length === 0 ? (
              <SectionCard>
                <EmptyBlock iconPath="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" title="No audit records" description="Audit entries appear as the business is managed." />
              </SectionCard>
            ) : (
              <DataTable headers={[{ h: "Date" }, { h: "Action" }, { h: "Entity" }, { h: "Details" }, { h: "By" }]}>
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-50 transition-colors duration-150">
                    <TdCell>{formatDate(log.createdAt)}</TdCell>
                    <TdCell><Chip variant={log.action === "REJECT" || log.action === "REVERSE" ? "danger" : log.action === "APPROVE" ? "success" : "neutral"}>{log.action}</Chip></TdCell>
                    <TdCell><span className="text-[11px]">{log.entityType} · {log.entityId.slice(0, 8)}</span></TdCell>
                    <TdCell><span className="text-[11px] text-text-muted max-w-sm block truncate">{log.metadata ? JSON.stringify(log.metadata) : "—"}</span></TdCell>
                    <TdCell>{log.actor?.name ?? "System"}</TdCell>
                  </tr>
                ))}
              </DataTable>
            )
          )}
        </>
      )}
      {notice && <Toast message={notice} onClose={() => setNotice("")} />}
    </div>
  );
}
