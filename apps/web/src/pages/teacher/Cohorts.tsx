import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Input, Skeleton, Icon } from "../../components/ui.tsx";

interface Cohort {
  id: string;
  name: string;
  createdAt: string;
  _count: { teams: number; members: number };
}

function Chip({ children, variant = "neutral" }: { children: React.ReactNode; variant?: "neutral" | "brand" }) {
  const styles: Record<string, string> = {
    neutral: "bg-surface-100 text-text-muted border-border-light",
    brand:   "bg-brand-50 text-brand-700 border-brand-200",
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

export default function TeacherCohorts() {
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const load = () => {
    api.get<Cohort[]>("/api/cohorts")
      .then(setCohorts)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setFormError("");
    try {
      await api.post("/api/cohorts", { name: name.trim() });
      setName("");
      setShowForm(false);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create cohort");
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-44" />
        </div>
        <Skeleton className="rounded-xl h-64" />
      </div>
    );

  const totalTeams = cohorts.reduce((s, c) => s + c._count.teams, 0);
  const totalMembers = cohorts.reduce((s, c) => s + c._count.members, 0);

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
            Teaching Workspace
          </p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
            Cohorts
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            Manage school cohorts and teams
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5 rounded-lg border border-border-light bg-surface px-3 py-1.5 text-[11px] shadow-xs">
            <span className="font-medium text-text-muted">Teams</span>
            <span className="font-semibold text-text-primary">{totalTeams}</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-border-light bg-surface px-3 py-1.5 text-[11px] shadow-xs">
            <span className="font-medium text-text-muted">Students</span>
            <span className="font-semibold text-text-primary">{totalMembers}</span>
          </div>
          <Button onClick={() => setShowForm(!showForm)} className="gap-1.5">
            {showForm ? "Cancel" : (<><Icon path="M12 5v14M5 12h14" size={14} />New Cohort</>)}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700" role="alert">
          {error}
        </div>
      )}

      {/* ── Create form ──────────────────────────────────────────────────── */}
      {showForm && (
        <SectionCard>
          <div className="px-5 pt-5 pb-4">
            <h2 className="text-[14px] font-semibold text-text-primary leading-tight">Create cohort</h2>
            <p className="mt-0.5 text-[11px] text-text-muted">Cohorts organize students and teams within your programs.</p>
          </div>
          <div className="border-t border-border-light px-5 py-4 bg-surface-50 rounded-b-xl">
            <form onSubmit={handleCreate} className="flex gap-3 items-end flex-wrap">
              <div className="flex-1 min-w-[200px]">
                <Input
                  label="Cohort name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. 2026 Cohort"
                  error={formError}
                  required
                />
              </div>
              <Button type="submit" disabled={saving} className="min-w-[120px]">
                {saving ? "Creating…" : "Create"}
              </Button>
            </form>
          </div>
        </SectionCard>
      )}

      {/* ── Cohort table ─────────────────────────────────────────────────── */}
      {cohorts.length === 0 ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-sky">
              <Icon path="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" size={22} className="text-sky-600" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No cohorts yet</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              Create your first cohort to organize students and teams.
            </p>
            <Button size="sm" className="mt-2" onClick={() => setShowForm(true)}>Create Cohort</Button>
          </div>
        </SectionCard>
      ) : (
        <SectionCard>
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
            <div>
              <h2 className="text-[14px] font-semibold text-text-primary leading-tight">
                {cohorts.length} Cohort{cohorts.length !== 1 ? "s" : ""}
              </h2>
              <p className="mt-0.5 text-[11px] text-text-muted">
                {totalMembers} student{totalMembers !== 1 ? "s" : ""} across {totalTeams} team{totalTeams !== 1 ? "s" : ""}
              </p>
            </div>
            <Chip variant="brand">Cohorts</Chip>
          </div>
          <div className="border-t border-border-light">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-surface-50">
                    {[
                      { h: "Name", align: "text-left" },
                      { h: "Teams", align: "text-right" },
                      { h: "Members", align: "text-right" },
                      { h: "Created", align: "text-right" },
                      { h: "Actions", align: "text-right" },
                    ].map(({ h, align }) => (
                      <th key={h} className={cn("border-b border-border-light px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted", align)}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cohorts.map((c) => (
                    <tr key={c.id} className="border-b border-border-light last:border-0 hover:bg-surface-50 transition-colors duration-150">
                      <td className="px-4 py-3">
                        <Link to={`/teacher/cohorts/${c.id}`} className="text-[12px] font-semibold text-text-primary hover:text-brand-600 transition-colors">
                          {c.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-text-secondary text-right tabular-nums">{c._count.teams}</td>
                      <td className="px-4 py-3 text-[12px] text-text-secondary text-right tabular-nums">{c._count.members}</td>
                      <td className="px-4 py-3 text-[12px] text-text-muted text-right">{formatDate(c.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <Link to={`/teacher/cohorts/${c.id}`}>
                          <Button size="sm" variant="outline">View cohort</Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
