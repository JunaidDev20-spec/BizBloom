import { useState, useEffect } from "react";
import { api } from "../../lib/api.ts";
import { useBusiness } from "../../lib/useBusiness.ts";
import { BusinessSelector } from "../../components/BusinessSelector.tsx";
import { rupeesToPaise } from "../../lib/format.ts";
import { generateIdempotencyKey } from "../../lib/idempotency.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Input, Select, Textarea, Icon } from "../../components/ui.tsx";

const CATEGORIES = ["SUPPLIES", "TRANSPORT", "MARKETING", "UTILITIES", "PACKAGING", "OTHER"];

function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border-light bg-surface shadow-xs", className)}>{children}</div>;
}

export default function RecordExpense() {
  const { selectedBusiness: business, loading: businessLoading, error: businessError } = useBusiness();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("OTHER");
  const [amountRupees, setAmountRupees] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(generateIdempotencyKey());

  useEffect(() => {
    const timer = setTimeout(() => {
      setTitle(""); setDescription(""); setCategory("OTHER"); setAmountRupees("");
      setIdempotencyKey(generateIdempotencyKey());
    }, 0);
    return () => clearTimeout(timer);
  }, [business?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setError(""); setSuccess("");
    setSaving(true);
    try {
      await api.post(`/api/businesses/${business.id}/expenses`, {
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        amountPaise: rupeesToPaise(parseFloat(amountRupees)),
        incurredAt: new Date().toISOString(),
      }, idempotencyKey);
      setSuccess(`Expense "${title}" recorded successfully.`);
      setTitle(""); setDescription(""); setCategory("OTHER"); setAmountRupees("");
      setIdempotencyKey(generateIdempotencyKey());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record expense");
    } finally {
      setSaving(false);
    }
  };

  if (businessLoading)
    return <div className="flex justify-center pt-20"><div className="h-10 w-10 animate-spin rounded-full border-3 border-surface-200 border-t-brand-600" /></div>;
  if (businessError)
    return <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{businessError}</div>;

  const header = (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">My Business</p>
      <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">Record an Expense</h1>
      <p className="mt-1 text-[13px] text-text-muted">{business ? business.name : "Log a business operating cost."}</p>
    </div>
  );

  if (!business)
    return (
      <div className="space-y-6 pb-8">
        {header}
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v2" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No business found</p>
          </div>
        </SectionCard>
      </div>
    );

  if (business.status === "SUSPENDED") {
    return (
      <div className="space-y-6 pb-8">
        {header}
        <BusinessSelector />
        <div className="status-bg-danger flex items-start gap-3 rounded-xl border border-danger-200 px-5 py-4">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-danger-100">
            <Icon path="M5 12H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M5 12V7a2 2 0 012-2h10a2 2 0 012 2v5" size={14} className="text-danger-600" />
          </div>
          <div>
            <p className="text-[13px] font-semibold text-danger-700">Business is suspended</p>
            <p className="mt-0.5 text-[12px] text-danger-600">New expenses are blocked until the business is reactivated.</p>
          </div>
        </div>
      </div>
    );
  }

  if (business.status !== "APPROVED") {
    return (
      <div className="space-y-6 pb-8">
        {header}
        <BusinessSelector />
        <div className="status-bg-warning flex items-start gap-3 rounded-xl border border-warning-200 px-5 py-4">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-warning-100">
            <Icon path="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" size={14} className="text-warning-600" />
          </div>
          <div>
            <p className="text-[13px] font-semibold text-warning-800">Your business needs to be approved before recording expenses.</p>
            <p className="mt-0.5 text-[12px] text-warning-700">Status: {business.status}</p>
          </div>
        </div>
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

      <div className="max-w-lg">
        <SectionCard>
          {/* Card header */}
          <div className="px-5 pt-5 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl status-bg-danger">
                <Icon path="M17 9l2 2m0 0l2 2m-2-2l-2 2m2-2V5a2 2 0 00-2-2H5a2 2 0 002 2v14a2 2 0 002 2h12a2 2 0 002-2v-3" size={17} className="text-danger-600" />
              </div>
              <div>
                <h2 className="text-[14px] font-semibold text-text-primary leading-tight">Expense details</h2>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  Operating expenses are costs for running your business (transport, supplies, etc.) and are separate from inventory purchases.
                </p>
              </div>
            </div>
          </div>

          {/* Form */}
          <div className="border-t border-border-light px-5 py-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input label="Title *" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Transport to market" required />
              <Textarea label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Additional details..." />
              <Select label="Category *" value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase()}</option>)}
              </Select>
              <Input label="Amount (₹) *" type="number" min="0.01" step="0.01" value={amountRupees} onChange={(e) => setAmountRupees(e.target.value)} placeholder="e.g. 50.00" required />
              <Button type="submit" disabled={saving} className="w-full">
                {saving ? "Recording…" : "Record Expense"}
              </Button>
            </form>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
