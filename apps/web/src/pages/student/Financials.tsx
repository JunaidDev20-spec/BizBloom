import { useState, useEffect } from "react";
import { api } from "../../lib/api.ts";
import { useBusiness } from "../../lib/useBusiness.ts";
import { BusinessSelector } from "../../components/BusinessSelector.tsx";
import { formatPaise } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Skeleton, Icon } from "../../components/ui.tsx";

interface Summary {
  revenue: number; cogs: number; grossProfit: number; operatingExpenses: number;
  netProfit: number; inventoryQuantity: number; inventoryValue: number;
  salesCount: number; expensesCount: number;
}

// ─── Local design primitives (Admin Dashboard language) ──────────────────────

function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border-light bg-surface shadow-xs", className)}>{children}</div>;
}

function CardHead({
  title,
  subtitle,
  badge,
}: {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
      <div className="min-w-0">
        <h2 className="text-[14px] font-semibold text-text-primary leading-tight">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[11px] text-text-muted">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">{badge}</div>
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

// ─── Main component ───────────────────────────────────────────────────────────

export default function Financials() {
  const { selectedBusiness: business, loading: businessLoading, error: businessError } = useBusiness();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!business) {
        setSummary(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      api.get<Summary>(`/api/businesses/${business.id}/summary`)
        .then((s) => { if (!cancelled) setSummary(s); })
        .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load summary"); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [business]);

  if (businessLoading || loading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-52" />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="rounded-xl h-36" />)}
        </div>
      </div>
    );
  if (businessError || error)
    return (
      <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">
        {businessError || error}
      </div>
    );

  const header = (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">My Business</p>
      <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">Financial Summary</h1>
      <p className="mt-1 text-[13px] text-text-muted">
        {business ? `${business.name} · All time` : "All-time figures for your business."}
      </p>
    </div>
  );

  if (!business)
    return (
      <div className="space-y-6 pb-8">
        {header}
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M9 19v-6a2 2 0 00-2-2H5a2 2 0 002 2v6a2 2 0 002 2h2a2 2 0 002-2z" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No business found</p>
          </div>
        </SectionCard>
      </div>
    );

  return (
    <div className="space-y-6 pb-8">
      {header}
      <BusinessSelector />

      {!summary ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M9 19v-6a2 2 0 00-2-2H5a2 2 0 002 2v6a2 2 0 002 2h2a2 2 0 002-2z" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No financial data yet</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              Record sales and expenses to see your financial summary.
            </p>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-6">

          {/* Income statement KPI cards */}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-3">Income statement</p>
            <div className="grid gap-4 md:grid-cols-3">
              <KpiCard label="Revenue" value={formatPaise(summary.revenue)} descriptor="All-time sales"
                iconPath="M13 9V3m6 6V3M3 12h18" iconColor="text-brand-600" bgClass="status-bg-brand" valueClass="text-brand-600" />
              <KpiCard label="Cost of Goods Sold" value={formatPaise(summary.cogs)} descriptor="Direct cost of products sold"
                iconPath="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4" iconColor="text-text-muted" bgClass="bg-surface-100" valueClass="text-text-primary" />
              <KpiCard label="Gross Profit" value={formatPaise(summary.grossProfit)} descriptor="Revenue minus COGS"
                iconPath="M13 10V3L4 14h7v7l9-11h-7z"
                iconColor={summary.grossProfit >= 0 ? "text-success-600" : "text-danger-600"}
                bgClass={summary.grossProfit >= 0 ? "status-bg-success" : "status-bg-danger"}
                valueClass={summary.grossProfit >= 0 ? "text-success-600" : "text-danger-600"} />
              <KpiCard label="Operating Expenses" value={formatPaise(summary.operatingExpenses)} descriptor="Running costs of the business"
                iconPath="M17 9l2 2m0 0l2 2m-2-2l-2 2m2-2V5a2 2 0 00-2-2H5a2 2 0 002 2v14a2 2 0 002 2h12a2 2 0 002-2v-3"
                iconColor="text-danger-600" bgClass="status-bg-danger" valueClass="text-danger-600" />
              <KpiCard label="Net Profit" value={formatPaise(summary.netProfit)} descriptor="After all costs"
                iconPath="M9 19v-6a2 2 0 00-2-2H5a2 2 0 002 2v6a2 2 0 002 2h2a2 2 0 002-2z"
                iconColor={summary.netProfit >= 0 ? "text-success-600" : "text-danger-600"}
                bgClass={summary.netProfit >= 0 ? "status-bg-success" : "status-bg-danger"}
                valueClass={summary.netProfit >= 0 ? "text-success-600" : "text-danger-600"} />
            </div>
          </div>

          {/* Inventory — 2 cards */}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-3">Inventory</p>
            <div className="grid gap-4 md:grid-cols-2">
              <KpiCard label="Units on Hand" value={String(summary.inventoryQuantity)} descriptor="Current stock position"
                iconPath="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4" iconColor="text-sky-600" bgClass="status-bg-sky" valueClass="text-sky-600" />
              <KpiCard label="Inventory Value" value={formatPaise(summary.inventoryValue)} descriptor="At average unit cost"
                iconPath="M13 9V3m6 6V3M3 12h18" iconColor="text-brand-600" bgClass="status-bg-brand" valueClass="text-brand-600" />
            </div>
          </div>

          {/* Activity counts */}
          <SectionCard>
            <CardHead
              title="Activity"
              subtitle="Completed transactions count."
            />
            <div className="border-t border-border-light px-5 py-5">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Completed Sales", value: summary.salesCount, iconPath: "M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5", bg: "status-bg-success", color: "text-success-600" },
                  { label: "Active Expenses", value: summary.expensesCount, iconPath: "M17 9l2 2m0 0l2 2m-2-2l-2 2m2-2V5a2 2 0 00-2-2H5a2 2 0 002 2v14a2 2 0 002 2h12a2 2 0 002-2v-3", bg: "status-bg-danger", color: "text-danger-600" },
                ].map((m) => (
                  <div key={m.label} className={cn("rounded-lg py-4 text-center", m.bg)}>
                    <div className="flex justify-center">
                      <Icon path={m.iconPath} size={18} className={m.color} />
                    </div>
                    <p className="mt-2 text-[22px] font-bold tabular-nums leading-none text-text-primary">
                      {m.value.toLocaleString("en-IN")}
                    </p>
                    <p className="mt-1.5 text-[10px] font-medium text-text-muted">{m.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </SectionCard>

          <p className="text-[11px] text-text-muted">
            Reversed sales and reversed expenses are excluded from all totals. Financial values are calculated by the server and not modifiable by users.
          </p>
        </div>
      )}
    </div>
  );
}
