import { useEffect, useState } from "react";
import { api } from "../../lib/api.ts";
import { formatDateTime } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Skeleton, Icon } from "../../components/ui.tsx";

interface Consent {
  id: string;
  status: "RECORDED" | "VERIFIED" | "WITHDRAWN";
  purpose: string;
  policyVersion: string;
  recordedAt: string;
  verifiedAt: string | null;
  verificationMethod: string | null;
  withdrawnAt: string | null;
  withdrawalReason: string | null;
  program: { id: string; name: string; academicYear: { name: string } };
  recordedBy: { name: string };
  verifiedBy: { name: string } | null;
  withdrawnBy: { name: string } | null;
  events: { id: string; event: string; occurredAt: string; note: string | null }[];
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
  const configs: Record<string, { variant: "success" | "warning" | "danger"; label: string }> = {
    VERIFIED: { variant: "success", label: "Verified" },
    RECORDED: { variant: "warning", label: "Recorded" },
    WITHDRAWN: { variant: "danger", label: "Withdrawn" },
  };
  return configs[status] || { variant: "neutral", label: status };
}

function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border-light bg-surface shadow-xs", className)}>{children}</div>;
}

/** Timeline row for a consent event. */
function TimelineRow({ event, occurredAt, note }: { event: string; occurredAt: string; note: string | null }) {
  return (
    <div className="flex items-start gap-3">
      <span className="relative flex h-2 w-2 shrink-0 rounded-full bg-brand-400 mt-1.5">
        <span className="absolute inline-flex h-full w-full rounded-full bg-brand-300 opacity-40" />
      </span>
      <div className="flex-1 min-w-0 pb-3">
        <p className="text-[12px] font-medium text-text-primary">{event}</p>
        <p className="text-[11px] text-text-muted">{formatDateTime(occurredAt)}{note ? ` · ${note}` : ""}</p>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function StudentConsent() {
  const [consents, setConsents] = useState<Consent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get<Consent[]>("/api/consent/mine")
      .then(setConsents)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-44" />
        </div>
        <Skeleton className="rounded-xl h-48" />
      </div>
    );
  if (error)
    return (
      <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{error}</div>
    );

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">My Business</p>
        <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">Guardian Consent</h1>
        <p className="mt-1 text-[13px] text-text-muted">
          View your consent records and their verification history.
        </p>
      </div>

      {consents.length === 0 ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No consent records</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              Your school will record guardian consent for programs that require it.
            </p>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-5">
          <p className="text-[11px] text-text-muted">
            {consents.length} record{consents.length !== 1 ? "s" : ""} · each card shows a consent record with its full verification history.
          </p>
          {consents.map((consent) => {
            const config = statusChip(consent.status);
            return (
              <SectionCard key={consent.id}>
                {/* Card header */}
                <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-100">
                      <Icon path="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" size={17} className={config.variant === "danger" ? "text-danger-500" : config.variant === "success" ? "text-success-500" : "text-warning-500"} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[14px] font-semibold text-text-primary leading-tight truncate">
                        {consent.program.name}
                      </h2>
                      <p className="mt-0.5 text-[11px] text-text-muted">
                        {consent.program.academicYear.name} · Policy {consent.policyVersion}
                      </p>
                    </div>
                  </div>
                  <Chip variant={config.variant}>{config.label}</Chip>
                </div>

                {/* Card body — details + timeline */}
                <div className="border-t border-border-light px-5 py-4 grid gap-6 md:grid-cols-5">
                  {/* Details */}
                  <div className="md:col-span-2 space-y-2.5">
                    {[
                      { label: "Recorded", value: `${formatDateTime(consent.recordedAt)} by ${consent.recordedBy.name}` },
                      consent.verifiedAt
                        ? { label: "Verified", value: `${formatDateTime(consent.verifiedAt)} via ${consent.verificationMethod}` }
                        : null,
                      consent.withdrawnAt
                        ? { label: "Withdrawn", value: `${formatDateTime(consent.withdrawnAt)}: ${consent.withdrawalReason}` }
                        : null,
                    ].filter((r): r is { label: string; value: string } => r !== null).map((r) => (
                      <div key={r.label}>
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">{r.label}</p>
                        <p className="text-[12px] text-text-secondary mt-0.5">{r.value}</p>
                      </div>
                    ))}
                    <p className="text-[11px] text-text-muted">Purpose: {consent.purpose}</p>
                  </div>

                  {/* Event timeline */}
                  <div className="md:col-span-3">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-3">Event timeline</p>
                    <div className="relative border-l border-border-light pl-4 ml-1">
                      {consent.events.map((event) => (
                        <TimelineRow
                          key={event.id}
                          event={event.event}
                          occurredAt={event.occurredAt}
                          note={event.note}
                        />
                      ))}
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
