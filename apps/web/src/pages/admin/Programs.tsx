import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import {
  PageHeader, Card, Button, Input, Textarea, Select, Badge, Spinner, ErrorBanner, EmptyState, Section,
} from "../../components/ui.tsx";

interface AcademicYear { id: string; name: string; status: string }
interface Program {
  id: string;
  name: string;
  status: "DRAFT" | "ACTIVE" | "COMPLETED" | "ARCHIVED";
  startDate: string;
  endDate: string;
  academicYear: { id: string; name: string };
  _count: { teacherAssignments: number; enrollments: number; businessPlans: number };
}

const statusConfig = {
  DRAFT: { color: "yellow" as const, label: "Draft" },
  ACTIVE: { color: "green" as const, label: "Active" },
  COMPLETED: { color: "blue" as const, label: "Completed" },
  ARCHIVED: { color: "slate" as const, label: "Archived" },
} as const;

const statusActions: Record<string, { label: string; nextStatus: string; variant: "primary" | "outline" | "danger" }[]> = {
  DRAFT: [{ label: "Activate", nextStatus: "ACTIVE", variant: "primary" }],
  ACTIVE: [
    { label: "Complete", nextStatus: "COMPLETED", variant: "outline" },
    { label: "Archive", nextStatus: "ARCHIVED", variant: "danger" },
  ],
  COMPLETED: [{ label: "Archive", nextStatus: "ARCHIVED", variant: "outline" }],
  ARCHIVED: [],
};

export default function AdminPrograms() {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [academicYearId, setAcademicYearId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [participationRules, setParticipationRules] = useState("");
  const [schoolPolicy, setSchoolPolicy] = useState("");
  const [requireGuardianConsent, setRequireGuardianConsent] = useState(true);

  const load = () => {
    Promise.all([
      api.get<AcademicYear[]>("/api/admin/academic-years"),
      api.get<Program[]>("/api/admin/programs"),
    ])
      .then(([y, p]) => {
        setYears(y);
        setPrograms(p);
        setAcademicYearId((prev) => prev || y.find((item) => item.status === "ACTIVE")?.id || y[0]?.id || "");
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setFormError("");
    try {
      await api.post("/api/admin/programs", {
        academicYearId,
        name: name.trim(),
        description: description.trim() || undefined,
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        participationRules: participationRules.trim() || undefined,
        schoolPolicy: schoolPolicy.trim() || undefined,
        requireGuardianConsent,
      });
      setName(""); setDescription(""); setStartDate(""); setEndDate("");
      setParticipationRules(""); setSchoolPolicy("");
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create program");
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (id: string, status: string) => {
    setError("");
    try {
      await api.post(`/api/admin/programs/${id}/status`, { status });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update program");
    }
  };

  if (loading) return <Spinner className="mt-20" size="lg" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Enterprise programs"
        description="Create and manage programs for each academic year. Assign teachers and enroll students."
      />
      {error && <ErrorBanner message={error} className="mb-6" />}

      <div className="grid gap-5 lg:grid-cols-[1fr_460px]">
        <Section title="Programs" description={programs.length ? `${programs.length} program${programs.length !== 1 ? "s" : ""} on record` : "No programs created yet."}>
          <Card>
            {programs.length === 0 ? (
              <EmptyState
                title="No enterprise programs"
                description="Create a program to define dates, rules, and consent requirements for student businesses."
                size="compact"
                action={<Button variant="outline" size="sm" onClick={() => document.getElementById("create-form")?.scrollIntoView({ behavior: "smooth" })}>Create program</Button>}
              />
            ) : (
              <div className="divide-y divide-border-light">
                {programs.map((program) => {
                  const config = statusConfig[program.status];
                  const actions = statusActions[program.status] || [];
                  return (
                    <div key={program.id} className="flex items-start justify-between gap-4 px-4 py-3.5 hover:bg-surface-50 transition-colors cursor-default">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <p className="font-medium text-text-primary truncate">{program.name}</p>
                          <Badge color={config.color} variant="dot">{config.label}</Badge>
                        </div>
                        <p className="text-[11px] text-text-muted">
                          {program.academicYear.name} · {formatDate(program.startDate)} – {formatDate(program.endDate)}
                        </p>
                        <p className="text-[11px] text-text-muted mt-1">
                          {program._count.teacherAssignments} teacher{program._count.teacherAssignments !== 1 ? "s" : ""} · {program._count.enrollments} enrolled · {program._count.businessPlans} plan{program._count.businessPlans !== 1 ? "s" : ""}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {actions.map((action) => (
                            <Button key={action.nextStatus} size="sm" variant={action.variant} onClick={() => void setStatus(program.id, action.nextStatus)}>
                              {action.label}
                            </Button>
                          ))}
                        </div>
                      </div>
                      <Link to={`/admin/programs/${program.id}`}>
                        <Button size="sm" variant="outline">Manage</Button>
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </Section>

        <Section title="Create program">
          <Card variant="outlined" className="p-5">
            <form onSubmit={create} className="space-y-3.5">
              <Select label="Academic Year" value={academicYearId} onChange={(e) => setAcademicYearId(e.target.value)} required>
                {years.map((year) => <option key={year.id} value={year.id}>{year.name} ({year.status})</option>)}
              </Select>
              <Input label="Program name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Youth Entrepreneurship 2026" required />
              <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Brief overview of the program" />
              <div className="grid gap-3 md:grid-cols-2">
                <Input label="Start date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
                <Input label="End date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
              </div>
              <Textarea label="Participation rules" value={participationRules} onChange={(e) => setParticipationRules(e.target.value)} rows={2} placeholder="Rules for student participation" />
              <Textarea label="School policy" value={schoolPolicy} onChange={(e) => setSchoolPolicy(e.target.value)} rows={2} placeholder="School-specific policies" />
              <div className="flex items-center gap-2 text-sm text-text-secondary">
                <input
                  type="checkbox"
                  checked={requireGuardianConsent}
                  onChange={(e) => setRequireGuardianConsent(e.target.checked)}
                  className="rounded border-border-medium text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:border-brand-500"
                />
                <label>Require guardian consent before business plan submission</label>
              </div>
              {formError && <ErrorBanner message={formError} />}
              <Button type="submit" disabled={saving} className="w-full md:w-auto min-w-[160px]">
                {saving ? "Creating…" : "Create program"}
              </Button>
            </form>
          </Card>
        </Section>
      </div>
    </div>
  );
}
