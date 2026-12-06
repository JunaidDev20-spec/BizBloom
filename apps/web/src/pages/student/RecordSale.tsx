import { useState, useEffect } from "react";
import { api } from "../../lib/api.ts";
import { useBusiness } from "../../lib/useBusiness.ts";
import { BusinessSelector } from "../../components/BusinessSelector.tsx";
import { formatPaise, rupeesToPaise } from "../../lib/format.ts";
import { generateIdempotencyKey } from "../../lib/idempotency.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Input, Select, Textarea, Icon, Skeleton } from "../../components/ui.tsx";

interface Product {
  id: string; name: string; unit: string; isActive: boolean;
  inventoryBalance: { quantityOnHand: number; averageUnitCostPaise: number } | null;
}
interface LineItem { productId: string; quantity: string; sellingPriceRupees: string }

const EMPTY_LINE: LineItem = { productId: "", quantity: "1", sellingPriceRupees: "" };

function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border-light bg-surface shadow-xs", className)}>{children}</div>;
}

function StatusBanner({ tone, title, message }: { tone: "danger" | "warning"; title: string; message: string }) {
  return (
    <div className={cn(
      "flex items-start gap-3 rounded-xl border px-5 py-4",
      tone === "danger" ? "status-bg-danger border-danger-200" : "status-bg-warning border-warning-200",
    )}>
      <div className={cn(
        "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
        tone === "danger" ? "bg-danger-100" : "bg-warning-100",
      )}>
        <Icon
          path={tone === "danger" ? "M5 12H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M5 12V7a2 2 0 012-2h10a2 2 0 012 2v5" : "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"}
          size={14}
          className={tone === "danger" ? "text-danger-600" : "text-warning-600"}
        />
      </div>
      <div>
        <p className={cn("text-[13px] font-semibold", tone === "danger" ? "text-danger-700" : "text-warning-800")}>{title}</p>
        <p className={cn("mt-0.5 text-[12px]", tone === "danger" ? "text-danger-600" : "text-warning-700")}>{message}</p>
      </div>
    </div>
  );
}

export default function RecordSale() {
  const { selectedBusiness: business, loading: businessLoading, error: businessError } = useBusiness();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [lines, setLines] = useState<LineItem[]>([{ ...EMPTY_LINE }]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(generateIdempotencyKey());

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!business || business.status !== "APPROVED") { setProducts([]); setLoading(false); return; }
      setLoading(true);
      api.get<Product[]>(`/api/businesses/${business.id}/products`)
        .then((p) => { if (!cancelled) setProducts(p.filter((x) => x.isActive)); })
        .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load products"); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [business]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLines([{ ...EMPTY_LINE }]);
      setNote("");
      setIdempotencyKey(generateIdempotencyKey());
    }, 0);
    return () => clearTimeout(timer);
  }, [business?.id]);

  const setLine = (idx: number, patch: Partial<LineItem>) => {
    setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const addLine = () => setLines((ls) => [...ls, { ...EMPTY_LINE }]);
  const removeLine = (idx: number) => setLines((ls) => ls.filter((_, i) => i !== idx));

  const lineTotal = (line: LineItem) => {
    const qty = parseInt(line.quantity) || 0;
    const price = rupeesToPaise(parseFloat(line.sellingPriceRupees) || 0);
    return qty * price;
  };

  const grandTotal = lines.reduce((s, l) => s + lineTotal(l), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setError(""); setSuccess("");
    const items = lines
      .filter((l) => l.productId && parseInt(l.quantity) > 0 && parseFloat(l.sellingPriceRupees) > 0)
      .map((l) => ({
        productId: l.productId,
        quantity: parseInt(l.quantity),
        unitSellingPricePaise: rupeesToPaise(parseFloat(l.sellingPriceRupees)),
      }));
    if (items.length === 0) { setError("Add at least one valid sale item."); return; }
    setSaving(true);
    try {
      const sale = await api.post<{ totalPaise: number }>(`/api/businesses/${business.id}/sales`, {
        items,
        note: note.trim() || undefined,
      }, idempotencyKey);
      setSuccess(`Sale recorded! Total: ${formatPaise(sale.totalPaise)}`);
      setLines([{ ...EMPTY_LINE }]);
      setNote("");
      setIdempotencyKey(generateIdempotencyKey());
      const p = await api.get<Product[]>(`/api/businesses/${business.id}/products`);
      setProducts(p.filter((x) => x.isActive));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record sale");
    } finally {
      setSaving(false);
    }
  };

  if (businessLoading || loading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-44" />
        </div>
        <Skeleton className="rounded-xl h-64" />
      </div>
    );
  if (businessError)
    return <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{businessError}</div>;

  const header = (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">My Business</p>
      <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">Record a Sale</h1>
      <p className="mt-1 text-[13px] text-text-muted">{business ? business.name : "Log a new sale."}</p>
    </div>
  );

  if (!business)
    return (
      <div className="space-y-6 pb-8">
        {header}
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No business found</p>
            <p className="text-[11px] text-text-muted">Register a business first.</p>
          </div>
        </SectionCard>
      </div>
    );

  if (business.status === "SUSPENDED") {
    return (
      <div className="space-y-6 pb-8">
        {header}
        <BusinessSelector />
        <StatusBanner
          tone="danger"
          title="Business is suspended"
          message="New sales are blocked until the business is reactivated."
        />
      </div>
    );
  }

  if (business.status !== "APPROVED") {
    return (
      <div className="space-y-6 pb-8">
        {header}
        <BusinessSelector />
        <StatusBanner
          tone="warning"
          title="Your business needs to be approved before recording sales."
          message={`Status: ${business.status}`}
        />
      </div>
    );
  }

  const availableProducts = products.filter((p) => (p.inventoryBalance?.quantityOnHand ?? 0) > 0);

  if (availableProducts.length === 0) {
    return (
      <div className="space-y-6 pb-8">
        {header}
        <BusinessSelector />
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-sky">
              <Icon path="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4" size={22} className="text-sky-600" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No stock available</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              Stock in some products before recording a sale.
            </p>
          </div>
        </SectionCard>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {header}
      <BusinessSelector />

      {error && (
        <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="status-bg-success rounded-xl border border-success-200 px-4 py-3 text-sm text-success-700" role="status">
          ✓ {success}
        </div>
      )}

      <SectionCard>
        {/* Card header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl status-bg-success">
              <Icon path="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17" size={17} className="text-success-600" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold text-text-primary leading-tight">Sale items</h2>
              <p className="mt-0.5 text-[11px] text-text-muted">
                Available stock: {availableProducts.length} product{availableProducts.length !== 1 ? "s" : ""}.
              </p>
            </div>
          </div>
          {/* Running total — prominent */}
          <div className="text-right shrink-0">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1">Total</p>
            <p className="text-[24px] font-bold tabular-nums leading-none text-brand-600">{formatPaise(grandTotal)}</p>
          </div>
        </div>

        {/* Form */}
        <div className="border-t border-border-light px-5 py-5">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-3">
              {lines.map((line, idx) => {
                const prod = availableProducts.find((p) => p.id === line.productId);
                const maxQty = prod?.inventoryBalance?.quantityOnHand ?? 0;
                return (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-12 md:col-span-5">
                      <Select label={idx === 0 ? "Product" : undefined} value={line.productId} onChange={(e) => setLine(idx, { productId: e.target.value })} required>
                        <option value="">Select product</option>
                        {availableProducts.map((p) => (
                          <option key={p.id} value={p.id}>{p.name} (stock: {p.inventoryBalance?.quantityOnHand ?? 0})</option>
                        ))}
                      </Select>
                    </div>
                    <div className="col-span-6 md:col-span-2">
                      <Input label={idx === 0 ? "Qty" : undefined} type="number" min="1" max={maxQty || undefined} value={line.quantity} onChange={(e) => setLine(idx, { quantity: e.target.value })} required />
                    </div>
                    <div className="col-span-6 md:col-span-3">
                      <Input label={idx === 0 ? "Selling price (₹)" : undefined} type="number" min="0.01" step="0.01" placeholder="e.g. 20.00" value={line.sellingPriceRupees} onChange={(e) => setLine(idx, { sellingPriceRupees: e.target.value })} required />
                    </div>
                    <div className="col-span-12 md:col-span-1 text-right">
                      <p className={cn("text-[11px] font-semibold text-brand-600", idx === 0 && "md:mt-6")}>
                        {formatPaise(lineTotal(line))}
                      </p>
                    </div>
                    <div className="col-span-12 md:col-span-1">
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLine(idx)}
                          className={cn("text-danger-400 hover:text-danger-600 text-lg", idx === 0 && "md:mt-5")}
                          aria-label="Remove line"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <Button type="button" variant="outline" size="sm" onClick={addLine} className="gap-1">
              <Icon path="M12 5v14M5 12h14" size={13} /> Add Product
            </Button>

            <div className="flex items-center justify-between border-t border-border-light pt-4">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">Sale total</span>
              <span className="text-[18px] font-bold tabular-nums text-brand-600">{formatPaise(grandTotal)}</span>
            </div>

            <Textarea label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Any note about this sale..." />

            <Button type="submit" disabled={saving || grandTotal === 0} className="w-full">
              {saving ? "Recording…" : "Record Sale"}
            </Button>
          </form>
        </div>
      </SectionCard>
    </div>
  );
}
