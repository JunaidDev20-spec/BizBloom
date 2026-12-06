import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../lib/api.ts";
import { rupeesToPaise, formatPaise } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Input, Textarea, Select, Skeleton, Icon } from "../../components/ui.tsx";

interface Program { id: string; name: string; status: string; academicYear: { name: string } }
interface Plan {
  id: string;
  programId: string;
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
  feedback: string | null;
}

const empty = {
  name: "", description: "", productOrService: "", targetCustomers: "",
  problemNeed: "", valueProposition: "", estimatedInvestment: "", expectedSellingPrice: "",
  estimatedCost: "", expectedRevenue: "", objectives: "", teamResponsibilities: "",
};

function formFromPlan(plan: Plan | null) {
  if (!plan) return empty;
  return {
    name: plan.name,
    description: plan.description ?? "",
    productOrService: plan.productOrService,
    targetCustomers: plan.targetCustomers,
    problemNeed: plan.problemNeed,
    valueProposition: plan.valueProposition,
    estimatedInvestment: plan.estimatedInvestmentPaise != null ? String(plan.estimatedInvestmentPaise / 100) : "",
    expectedSellingPrice: plan.expectedSellingPricePaise != null ? String(plan.expectedSellingPricePaise / 100) : "",
    estimatedCost: plan.estimatedCostPaise != null ? String(plan.estimatedCostPaise / 100) : "",
    expectedRevenue: plan.expectedRevenuePaise != null ? String(plan.expectedRevenuePaise / 100) : "",
    objectives: plan.objectives,
    teamResponsibilities: plan.teamResponsibilities,
  };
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

function statusChip(status: string): { variant: "success" | "brand" | "warning" | "danger" | "neutral"; label: string } {
  const configs: Record<string, { variant: "success" | "brand" | "warning" | "danger" | "neutral"; label: string }> = {
    APPROVED: { variant: "success", label: "Approved" },
    SUBMITTED: { variant: "brand", label: "Submitted" },
    CHANGES_REQUESTED: { variant: "warning", label: "Changes Requested" },
    REJECTED: { variant: "danger", label: "Rejected" },
    DRAFT: { variant: "neutral", label: "Draft" },
  };
  return configs[status] || { variant: "neutral", label: status };
}

function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border-light bg-surface shadow-xs", className)}>{children}</div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1">{label}</p>
      <p className="text-[12px] text-text-primary">{children}</p>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function StudentBusinessPlan() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [form, setForm] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const selectedRef = useRef(selectedProgramId);

  useEffect(() => { selectedRef.current = selectedProgramId; }, [selectedProgramId]);

  const load = useCallback(() => {
    Promise.all([
      api.get<Program[]>("/api/programs"),
      api.get<Plan[]>("/api/business-plans/mine"),
    ])
      .then(([p, plans]) => {
        const nextSelected = selectedRef.current || plans[0]?.programId || p.find((item) => item.status === "ACTIVE")?.id || "";
        setPrograms(p);
        setPlans(plans);
        setSelectedProgramId(nextSelected);
        setForm(formFromPlan(plans.find((plan) => plan.programId === nextSelected) ?? null));
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const selectedPlan = plans.find((p) => p.programId === selectedProgramId) ?? null;

  const selectProgram = (programId: string) => {
    setSelectedProgramId(programId);
    setForm(formFromPlan(plans.find((plan) => plan.programId === programId) ?? null));
  };

  const setField = (key: keyof typeof empty, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const save = async (submit: boolean) => {
    if (!selectedProgramId) return;
    if (submit) setSubmitting(true); else setSaving(true);
    setError("");
    try {
      const plan = await api.post<Plan>("/api/business-plans", {
        programId: selectedProgramId,
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        productOrService: form.productOrService.trim(),
        targetCustomers: form.targetCustomers.trim(),
        problemNeed: form.problemNeed.trim(),
        valueProposition: form.valueProposition.trim(),
        estimatedInvestmentPaise: form.estimatedInvestment ? rupeesToPaise(form.estimatedInvestment) : undefined,
        expectedSellingPricePaise: form.expectedSellingPrice ? rupeesToPaise(form.expectedSellingPrice) : undefined,
        estimatedCostPaise: form.estimatedCost ? rupeesToPaise(form.estimatedCost) : undefined,
        expectedRevenuePaise: form.expectedRevenue ? rupeesToPaise(form.expectedRevenue) : undefined,
        objectives: form.objectives.trim(),
        teamResponsibilities: form.teamResponsibilities.trim(),
      });
      if (submit) {
        await api.post(`/api/business-plans/${plan.id}/submit`);
      }
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save plan");
    } finally {
      setSaving(false); setSubmitting(false);
    }
  };

  if (loading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-44" />
        </div>
        <Skeleton className="rounded-xl h-20" />
        <Skeleton className="rounded-xl h-96" />
      </div>
    );

  if (programs.length === 0)
    return (
      <div className="space-y-6 pb-8">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">My Business</p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">Business Plan</h1>
        </div>
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No programs available</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              You need to be enrolled in an active enterprise program.
            </p>
          </div>
        </SectionCard>
      </div>
    );

  const canEdit = !selectedPlan || selectedPlan.status === "DRAFT" || selectedPlan.status === "CHANGES_REQUESTED";

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">My Business</p>
        <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">Business Plan</h1>
        <p className="mt-1 text-[13px] text-text-muted">
          Prepare your business proposal before registering an operational business.
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700" role="alert">
          {error}
        </div>
      )}

      {/* ── Program selector + status ────────────────────────────────────── */}
      <SectionCard>
        <div className="px-5 py-4 space-y-3">
          <Select label="Enterprise program" value={selectedProgramId} onChange={(e) => selectProgram(e.target.value)}>
            {programs.map((program) => (
              <option key={program.id} value={program.id}>
                {program.name} · {program.academicYear.name} ({program.status})
              </option>
            ))}
          </Select>
          {selectedPlan && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] text-text-muted">Status:</span>
              <Chip variant={statusChip(selectedPlan.status).variant}>{statusChip(selectedPlan.status).label}</Chip>
            </div>
          )}
        </div>
      </SectionCard>

      {canEdit ? (
        <SectionCard>
          {/* Card header */}
          <div className="px-5 pt-5 pb-4">
            <h2 className="text-[14px] font-semibold text-text-primary leading-tight">Plan details</h2>
            <p className="mt-0.5 text-[11px] text-text-muted">
              Draft your proposal. You can save as a draft or submit for teacher review.
            </p>
          </div>

          {/* Form */}
          <div className="border-t border-border-light px-5 py-5">
            <form onSubmit={(e) => { e.preventDefault(); void save(false); }} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Input label="Business name *" value={form.name} onChange={(e) => setField("name", e.target.value)} required />
                <Input label="Product or service *" value={form.productOrService} onChange={(e) => setField("productOrService", e.target.value)} required />
                <Input label="Target customers *" value={form.targetCustomers} onChange={(e) => setField("targetCustomers", e.target.value)} required />
                <Input label="Value proposition *" value={form.valueProposition} onChange={(e) => setField("valueProposition", e.target.value)} required />
                <Input label="Problem / need *" value={form.problemNeed} onChange={(e) => setField("problemNeed", e.target.value)} required />
                <Input label="Objectives *" value={form.objectives} onChange={(e) => setField("objectives", e.target.value)} required />
              </div>
              <Textarea label="Description" value={form.description} onChange={(e) => setField("description", e.target.value)} rows={2} placeholder="Brief description of your business" />
              <Textarea label="Team responsibilities *" value={form.teamResponsibilities} onChange={(e) => setField("teamResponsibilities", e.target.value)} rows={2} required />
              <div className="grid gap-4 md:grid-cols-4">
                <Input label="Investment (₹)" value={form.estimatedInvestment} onChange={(e) => setField("estimatedInvestment", e.target.value)} inputMode="decimal" placeholder="0.00" />
                <Input label="Selling price (₹)" value={form.expectedSellingPrice} onChange={(e) => setField("expectedSellingPrice", e.target.value)} inputMode="decimal" placeholder="0.00" />
                <Input label="Estimated costs (₹)" value={form.estimatedCost} onChange={(e) => setField("estimatedCost", e.target.value)} inputMode="decimal" placeholder="0.00" />
                <Input label="Expected revenue (₹)" value={form.expectedRevenue} onChange={(e) => setField("expectedRevenue", e.target.value)} inputMode="decimal" placeholder="0.00" />
              </div>
              <div className="flex gap-2 pt-2 border-t border-border-light">
                <Button type="submit" disabled={saving} className="flex-1" variant="secondary">
                  {saving ? "Saving…" : "Save Draft"}
                </Button>
                <Button type="button" onClick={() => void save(true)} disabled={submitting} className="flex-1" variant="primary">
                  {submitting ? "Submitting…" : "Submit for Review"}
                </Button>
              </div>
            </form>
          </div>
        </SectionCard>
      ) : (
        <SectionCard>
          <div className="px-5 pt-5 pb-4">
            <h2 className="text-[14px] font-semibold text-text-primary leading-tight">Plan submitted</h2>
            <p className="mt-0.5 text-[11px] text-text-muted">This plan has been submitted for review.</p>
          </div>
          <div className="border-t border-border-light px-5 py-5 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Business name">{selectedPlan?.name}</Field>
              <Field label="Product / service">{selectedPlan?.productOrService}</Field>
              <Field label="Target customers">{selectedPlan?.targetCustomers}</Field>
              <Field label="Value proposition">{selectedPlan?.valueProposition}</Field>
              <Field label="Problem / need">{selectedPlan?.problemNeed}</Field>
              <Field label="Objectives">{selectedPlan?.objectives}</Field>
              <div className="md:col-span-2"><Field label="Team responsibilities">{selectedPlan?.teamResponsibilities}</Field></div>
            </div>

            {selectedPlan && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: "Investment", value: selectedPlan.estimatedInvestmentPaise },
                  { label: "Selling price", value: selectedPlan.expectedSellingPricePaise },
                  { label: "Estimated costs", value: selectedPlan.estimatedCostPaise },
                  { label: "Expected revenue", value: selectedPlan.expectedRevenuePaise },
                ].map((m) => (
                  <div key={m.label} className="rounded-lg bg-surface-50 border border-border-light py-3 px-3 text-center">
                    <p className="text-[16px] font-bold tabular-nums text-text-primary">
                      {m.value != null ? formatPaise(m.value) : "—"}
                    </p>
                    <p className="mt-1 text-[10px] font-medium text-text-muted">{m.label}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-lg bg-surface-50 border border-border-light p-4">
              <p className="text-[12px] text-text-secondary">
                This plan has been submitted for review. A teacher will evaluate it. You can revise it only if changes are requested.
              </p>
            </div>

            {selectedPlan?.feedback && (
              <div className="rounded-lg border border-warning-200 bg-warning-50 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-warning-700 mb-1.5">Teacher feedback</p>
                <p className="text-[12px] text-warning-800">{selectedPlan.feedback}</p>
              </div>
            )}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
