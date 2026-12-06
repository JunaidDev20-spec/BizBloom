import { useState, useEffect, useCallback } from "react";
import { api } from "../../lib/api.ts";
import { useBusiness } from "../../lib/useBusiness.ts";
import { BusinessSelector } from "../../components/BusinessSelector.tsx";
import { formatPaise, rupeesToPaise, formatDateTime } from "../../lib/format.ts";
import { generateIdempotencyKey } from "../../lib/idempotency.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Input, Badge, Icon, Skeleton } from "../../components/ui.tsx";

interface Product {
  id: string; name: string; description: string | null; sku: string | null; unit: string; isActive: boolean;
  inventoryBalance: { quantityOnHand: number; averageUnitCostPaise: number } | null;
}
interface Movement { id: string; type: string; quantity: number; unitCostPaise: number; note: string | null; createdAt: string }

function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border-light bg-surface shadow-xs", className)}>{children}</div>;
}

function StatusBanner({
  tone,
  title,
  message,
}: {
  tone: "danger" | "warning";
  title: string;
  message: string;
}) {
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

export default function Products() {
  const { selectedBusiness: business, loading: businessLoading, error: businessError } = useBusiness();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSku, setNewSku] = useState("");
  const [newUnit, setNewUnit] = useState("piece");
  const [newProductKey, setNewProductKey] = useState(generateIdempotencyKey());
  const [addError, setAddError] = useState("");
  const [addSaving, setAddSaving] = useState(false);

  const [stockProductId, setStockProductId] = useState("");
  const [stockQty, setStockQty] = useState("");
  const [stockPrice, setStockPrice] = useState("");
  const [stockNote, setStockNote] = useState("");
  const [stockError, setStockError] = useState("");
  const [stockSaving, setStockSaving] = useState(false);
  const [stockIdempotencyKey, setStockIdempotencyKey] = useState(generateIdempotencyKey());

  const [movProductId, setMovProductId] = useState("");
  const [movements, setMovements] = useState<Movement[]>([]);
  const [movLoading, setMovLoading] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState("");
  const [toggleKeys, setToggleKeys] = useState<Record<string, string>>({});

  const loadProducts = useCallback((bizId: string) => {
    setLoading(true);
    api.get<Product[]>(`/api/businesses/${bizId}/products`)
      .then(setProducts)
      .catch(() => { /* best-effort */ })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!business) { setProducts([]); setLoading(false); return; }
      loadProducts(business.id);
    }, 0);
    return () => clearTimeout(timer);
  }, [business, loadProducts]);

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setAddSaving(true); setAddError("");
    try {
      await api.post(`/api/businesses/${business.id}/products`, {
        name: newName.trim(),
        sku: newSku.trim() || undefined,
        unit: newUnit.trim() || "piece",
      }, newProductKey);
      setNewName(""); setNewSku(""); setNewUnit("piece");
      setNewProductKey(generateIdempotencyKey());
      setShowAddForm(false);
      loadProducts(business.id);
    } catch (err) { setAddError(err instanceof Error ? err.message : "Failed"); }
    finally { setAddSaving(false); }
  };

  const handleStockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setStockSaving(true); setStockError("");
    try {
      await api.post(`/api/products/${stockProductId}/stock-in`, {
        quantity: parseInt(stockQty),
        unitCostPaise: rupeesToPaise(stockPrice),
        note: stockNote.trim() || undefined,
      }, stockIdempotencyKey);
      setStockQty(""); setStockPrice(""); setStockNote("");
      setStockProductId("");
      setStockIdempotencyKey(generateIdempotencyKey());
      if (business) loadProducts(business.id);
    } catch (err) { setStockError(err instanceof Error ? err.message : "Failed"); }
    finally { setStockSaving(false); }
  };

  const viewMovements = async (productId: string) => {
    if (movProductId === productId) { setMovProductId(""); return; }
    setMovProductId(productId);
    setMovLoading(true);
    try {
      const m = await api.get<Movement[]>(`/api/products/${productId}/inventory/movements`);
      setMovements(m);
    } catch { /* optional */ }
    finally { setMovLoading(false); }
  };

  const toggleActive = async (product: Product) => {
    if (togglingId) return;
    setTogglingId(product.id);
    setToggleError("");
    const idempotencyKey = toggleKeys[product.id] ?? generateIdempotencyKey();
    if (!toggleKeys[product.id]) setToggleKeys((prev) => ({ ...prev, [product.id]: idempotencyKey }));
    try {
      await api.patch(`/api/products/${product.id}`, { isActive: !product.isActive }, idempotencyKey);
      if (business) loadProducts(business.id);
      setToggleKeys((prev) => { const next = { ...prev }; delete next[product.id]; return next; });
    } catch (err) { setToggleError(err instanceof Error ? err.message : "Failed"); }
    finally { setTogglingId(null); }
  };

  if (loading || businessLoading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-52" />
        </div>
        <Skeleton className="rounded-xl h-64" />
      </div>
    );
  if (businessError)
    return <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{businessError}</div>;

  const header = (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">My Business</p>
        <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">Products &amp; Inventory</h1>
        <p className="mt-1 text-[13px] text-text-muted">{business ? business.name : "Manage your product catalogue and stock."}</p>
      </div>
    </div>
  );

  if (!business)
    return (
      <div className="space-y-6 pb-8">
        {header}
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4" size={22} className="text-brand-500" />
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
          message="Stock-in and product changes are blocked until the business is reactivated."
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
          title="Your business needs to be approved before managing products."
          message={`Status: ${business.status}`}
        />
      </div>
    );
  }

  const stockProduct = products.find((p) => p.id === stockProductId);

  return (
    <div className="space-y-6 pb-8">
      {header}
      <div className="flex justify-end">
        <Button onClick={() => setShowAddForm(!showAddForm)} className="gap-1.5">
          {showAddForm ? "Cancel" : (<><Icon path="M12 5v14M5 12h14" size={14} />Add Product</>)}
        </Button>
      </div>
      <BusinessSelector />

      {/* ── Add product form ────────────────────────────────────────────── */}
      {showAddForm && (
        <SectionCard>
          <div className="px-5 pt-5 pb-4">
            <h2 className="text-[14px] font-semibold text-text-primary leading-tight">New product</h2>
            <p className="mt-0.5 text-[11px] text-text-muted">Add an item to your catalogue.</p>
          </div>
          <div className="border-t border-border-light px-5 py-4 bg-surface-50 rounded-b-xl">
            <form onSubmit={handleAddProduct} className="grid gap-3 md:grid-cols-4 items-end">
              <div className="md:col-span-2">
                <Input label="Name *" value={newName} onChange={(e) => setNewName(e.target.value)} error={addError} required />
              </div>
              <Input label="SKU (optional)" value={newSku} onChange={(e) => setNewSku(e.target.value)} />
              <Input label="Unit" value={newUnit} onChange={(e) => setNewUnit(e.target.value)} />
              <div className="md:col-span-4">
                <Button type="submit" disabled={addSaving}>{addSaving ? "Adding…" : "Add Product"}</Button>
              </div>
            </form>
          </div>
        </SectionCard>
      )}

      {/* ── Inline stock-in form ────────────────────────────────────────── */}
      {stockProductId && stockProduct && (
        <SectionCard>
          <div className="px-5 pt-5 pb-4">
            <h2 className="text-[14px] font-semibold text-text-primary leading-tight">
              Stock in: {stockProduct.name}
            </h2>
            <p className="mt-0.5 text-[11px] text-text-muted">
              Current quantity: {stockProduct.inventoryBalance?.quantityOnHand ?? 0} {stockProduct.unit}(s)
            </p>
          </div>
          <div className="border-t border-border-light px-5 py-4 status-bg-brand rounded-b-xl">
            <form onSubmit={handleStockIn} className="grid gap-3 md:grid-cols-4 items-end">
              <Input label="Quantity *" type="number" min="1" value={stockQty} onChange={(e) => setStockQty(e.target.value)} required />
              <Input label="Unit cost (₹) *" type="number" min="0.01" step="0.01" value={stockPrice} onChange={(e) => setStockPrice(e.target.value)} required placeholder="e.g. 10.00" />
              <Input label="Note" value={stockNote} onChange={(e) => setStockNote(e.target.value)} />
              <div className="flex gap-2">
                <Button type="submit" disabled={stockSaving} className="flex-1">{stockSaving ? "Recording…" : "Record Stock-In"}</Button>
                <Button type="button" variant="secondary" onClick={() => setStockProductId("")}>Cancel</Button>
              </div>
              {stockError && <p className="md:col-span-4 text-[11px] text-danger-600">{stockError}</p>}
            </form>
          </div>
        </SectionCard>
      )}

      {/* ── Product cards ───────────────────────────────────────────────── */}
      {products.length === 0 ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-sky">
              <Icon path="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4" size={22} className="text-sky-600" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No products yet</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              Add your first product to start tracking inventory.
            </p>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-4">
          <p className="text-[11px] text-text-muted">
            {products.length} product{products.length !== 1 ? "s" : ""} · each card shows stock level, average cost, and quick actions.
          </p>
          {toggleError && <p className="text-[11px] text-danger-600">{toggleError}</p>}
          {products.map((p) => (
            <SectionCard key={p.id}>
              {/* Product header */}
              <div className="flex items-start justify-between gap-4 px-5 py-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-100">
                    <Icon path="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" size={17} className="text-sky-600" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-[13px] font-semibold text-text-primary truncate">{p.name}</p>
                      {p.sku && <span className="text-[11px] text-text-muted">SKU: {p.sku}</span>}
                      <Badge color={p.isActive ? "green" : "slate"} variant="dot">{p.isActive ? "Active" : "Inactive"}</Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-text-muted">
                      Unit: {p.unit} · Qty: <strong className="text-text-secondary">{p.inventoryBalance?.quantityOnHand ?? 0}</strong> · Avg cost: {p.inventoryBalance ? formatPaise(p.inventoryBalance.averageUnitCostPaise) : "—"}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 flex-wrap shrink-0">
                  <Button size="sm" variant="primary" onClick={() => setStockProductId(stockProductId === p.id ? "" : p.id)}>
                    {stockProductId === p.id ? "Cancel" : "Stock In"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void viewMovements(p.id)}>
                    {movProductId === p.id ? "Hide" : "History"}
                  </Button>
                  <Button size="sm" variant="secondary" disabled={togglingId === p.id} onClick={() => void toggleActive(p)}>
                    {togglingId === p.id ? "Updating…" : p.isActive ? "Deactivate" : "Activate"}
                  </Button>
                </div>
              </div>

              {/* Movement history */}
              {movProductId === p.id && (
                <div className="border-t border-border-light px-5 py-4 bg-surface-50 rounded-b-xl">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-3">Movement history</p>
                  {movLoading ? (
                    <div className="flex justify-center py-4"><Skeleton className="h-6 w-40" /></div>
                  ) : movements.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-6 text-center">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-100">
                        <Icon path="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" size={16} className="text-text-muted" />
                      </div>
                      <p className="text-[12px] font-semibold text-text-secondary">No movements yet</p>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-border-light overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="bg-surface-50">
                              {[
                                { h: "Date", align: "" },
                                { h: "Type", align: "" },
                                { h: "Qty", align: "text-right" },
                                { h: "Unit Cost", align: "text-right" },
                                { h: "Note", align: "" },
                              ].map(({ h, align }) => (
                                <th key={h} className={cn("border-b border-border-light px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted", align)}>
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {movements.map((m) => (
                              <tr key={m.id} className="border-b border-border-light last:border-0 hover:bg-surface-50 transition-colors duration-150">
                                <td className="px-4 py-3 text-[12px] text-text-secondary whitespace-nowrap">{formatDateTime(m.createdAt)}</td>
                                <td className="px-4 py-3">
                                  <Badge color={m.type === "STOCK_IN" ? "green" : m.type.includes("REVERSAL") ? "yellow" : "blue"} variant="dot">
                                    {m.type.replace("_", " ")}
                                  </Badge>
                                </td>
                                <td className="px-4 py-3 text-[12px] text-text-secondary text-right tabular-nums">{m.quantity}</td>
                                <td className="px-4 py-3 text-[12px] text-text-secondary text-right tabular-nums">{formatPaise(m.unitCostPaise)}</td>
                                <td className="px-4 py-3 text-[12px] text-text-secondary">{m.note ?? "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </SectionCard>
          ))}
        </div>
      )}
    </div>
  );
}
