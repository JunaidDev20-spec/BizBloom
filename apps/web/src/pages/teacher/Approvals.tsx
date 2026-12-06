import { useState, useEffect } from "react";
import { api } from "../../lib/api.ts";
import { generateIdempotencyKey } from "../../lib/idempotency.ts";
import { formatDate } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Textarea, Skeleton, Icon } from "../../components/ui.tsx";

interface Member {
  user: { id: string; name: string; username: string };
}

interface Business {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  team: {
    name: string;
    cohort: { name: string };
    members: Member[];
  };
}

interface ActionState {
  id: string;
  kind: "approve" | "reject";
  note: string;
  idempotencyKey: string;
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

function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border-light bg-surface shadow-xs", className)}>{children}</div>;
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Approvals() {
  const [pending, setPending] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [action, setAction] = useState<ActionState | null>(null);
  const [notice, setNotice] = useState("");

  const load = () => {
    setLoading(true);
    api.get<Business[]>("/api/teacher/businesses/pending")
      .then(setPending)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const submit = async () => {
    if (!action) return;
    setAction({ ...action, saving: true, error: "" });
    try {
      const path = `/api/businesses/${action.id}/${action.kind}`;
      await api.post(path, { note: action.note || undefined }, action.idempotencyKey);
      setNotice(action.kind === "approve" ? "Business approved" : "Business rejected");
      setAction(null);
      load();
    } catch (err) {
      setAction((prev) =>
        prev ? { ...prev, saving: false, error: err instanceof Error ? err.message : "Failed" } : null,
      );
    }
  };

  if (loading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-52" />
        </div>
        <div className="space-y-4">
          {[0, 1].map((i) => <Skeleton key={i} className="rounded-xl h-44" />)}
        </div>
      </div>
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
            Business approvals
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            Review and approve or reject {pending.length} student business registration{pending.length !== 1 ? "s" : ""} for your assigned programs.
          </p>
        </div>
        <Chip variant={pending.length > 0 ? "brand" : "neutral"}>{pending.length} pending</Chip>
      </div>

      {error && (
        <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="status-bg-success rounded-xl border border-success-200 px-4 py-3 text-sm text-success-700" role="status">
          {notice}
        </div>
      )}

      {pending.length === 0 ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-success">
              <Icon path="M5 13l4 4L19 7" size={22} className="text-success-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No pending approvals</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              All submitted businesses have been reviewed. New submissions will appear here.
            </p>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-4">
          {pending.map((b) => (
            <SectionCard key={b.id}>
              {/* Card header */}
              <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-100">
                    <Icon path="M9 12h6m-6 4h6m-6-8h6M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2z" size={17} className="text-brand-600" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[14px] font-semibold text-text-primary leading-tight">{b.name}</h2>
                    <p className="mt-0.5 text-[11px] text-text-muted">
                      {b.team.name} · {b.team.cohort.name} · Submitted {formatDate(b.createdAt)}
                    </p>
                  </div>
                </div>
                <Chip variant="warning">Pending</Chip>
              </div>

              {/* Card body */}
              <div className="border-t border-border-light px-5 py-4">
                {b.description && (
                  <p className="text-[12px] text-text-secondary mb-3">{b.description}</p>
                )}
                {b.team.members.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {b.team.members.map((m) => (
                      <span
                        key={m.user.id}
                        className="inline-flex items-center rounded-full border border-border-light bg-surface-100 px-2.5 py-0.5 text-[10px] font-medium text-text-secondary"
                      >
                        {m.user.name}
                      </span>
                    ))}
                  </div>
                )}
                {action?.id !== b.id && (
                  <div className="mt-4 flex gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() =>
                        setAction({ id: b.id, kind: "approve", note: "", idempotencyKey: generateIdempotencyKey(), saving: false, error: "" })
                      }
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        setAction({ id: b.id, kind: "reject", note: "", idempotencyKey: generateIdempotencyKey(), saving: false, error: "" })
                      }
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>

              {/* Inline action panel */}
              {action?.id === b.id && (
                <div className="border-t border-border-light px-5 py-4 space-y-3 bg-surface-50 rounded-b-xl">
                  <Textarea
                    label={`Note for ${action.kind === "approve" ? "approval" : "rejection"} (optional)`}
                    value={action.note}
                    onChange={(e) => setAction({ ...action, note: e.target.value })}
                    rows={2}
                    placeholder="Optional feedback for the team..."
                  />
                  {action.error && <p className="text-[11px] text-danger-600">{action.error}</p>}
                  <div className="flex gap-2">
                    <Button
                      variant={action.kind === "approve" ? "primary" : "danger"}
                      disabled={action.saving}
                      onClick={() => void submit()}
                    >
                      {action.saving
                        ? "Saving…"
                        : action.kind === "approve"
                          ? "Confirm Approve"
                          : "Confirm Reject"}
                    </Button>
                    <Button variant="secondary" onClick={() => setAction(null)}>Cancel</Button>
                  </div>
                </div>
              )}
            </SectionCard>
          ))}
        </div>
      )}
    </div>
  );
}
