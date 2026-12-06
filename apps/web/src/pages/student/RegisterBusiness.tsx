import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { cn } from "../../lib/cn.ts";
import { Button, Input, Textarea, Select, Skeleton, Icon } from "../../components/ui.tsx";

interface Team { teamId: string; team: { name: string; cohort: { name: string } } }
interface Business { id: string; name: string; status: string; teamId: string }
interface Plan { id: string; name: string; status: string }

function Chip({ children, variant = "neutral" }: { children: React.ReactNode; variant?: "neutral" | "success" | "warning" | "danger" }) {
  const styles: Record<string, string> = {
    neutral: "bg-surface-100 text-text-muted border-border-light",
    success: "bg-success-50 text-success-700 border-success-200",
    warning: "bg-warning-50 text-warning-700 border-warning-200",
    danger:  "bg-danger-50 text-danger-700 border-danger-200",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", styles[variant])}>
      {children}
    </span>
  );
}

export default function RegisterBusiness() {
  const navigate = useNavigate();
  const [teams, setTeams] = useState<Team[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    Promise.all([
      api.get<Team[]>("/api/students/me/team"),
      api.get<Business[]>("/api/businesses"),
      api.get<Plan[]>("/api/business-plans/mine"),
    ])
      .then(([t, b, p]) => {
        setTeams(t);
        setBusinesses(b);
        setPlans(p);
        setSelectedTeamId((prev) => prev || t[0]?.teamId || "");
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const selectedTeam = teams.find((team) => team.teamId === selectedTeamId) ?? teams[0];
  const existing = businesses.find((business) => business.teamId === selectedTeam?.teamId) ?? null;
  const approvedPlan = plans.find((plan) => plan.status === "APPROVED") ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeam) return;
    setSaving(true); setFormError("");
    try {
      await api.post("/api/businesses", {
        teamId: selectedTeam.teamId,
        name: name.trim(),
        description: description.trim() || undefined,
        businessPlanId: approvedPlan?.id,
      });
      navigate("/student");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to register business");
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <div className="flex justify-center pt-12 pb-8">
        <div className="w-full max-w-lg space-y-4">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-52" />
          <Skeleton className="rounded-xl h-64" />
        </div>
      </div>
    );

  const team = selectedTeam;

  const teamSelector = teams.length > 1 ? (
    <div className="rounded-xl border border-border-light bg-surface shadow-xs p-4">
      <Select label="Team" value={selectedTeamId} onChange={(e) => setSelectedTeamId(e.target.value)}>
        {teams.map((t) => <option key={t.teamId} value={t.teamId}>{t.team.name} · {t.team.cohort.name}</option>)}
      </Select>
    </div>
  ) : null;

  const header = (title: string, description: string) => (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">My Business</p>
      <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">{title}</h1>
      <p className="mt-1 text-[13px] text-text-muted">{description}</p>
    </div>
  );

  if (!team) {
    return (
      <div className="space-y-6 pb-8">
        {header("Register Business", "Register your team's business for approval.")}
        <div className="rounded-xl border border-border-light bg-surface shadow-xs">
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-brand">
              <Icon path="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" size={22} className="text-brand-500" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No team assigned</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              You need to be assigned to a team before registering a business.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (existing) {
    const variant = existing.status === "APPROVED" ? "success" : existing.status === "PENDING" ? "warning" : "danger";
    return (
      <div className="space-y-6 pb-8">
        {header("Register Business", `Registering for ${team.team.name} · ${team.team.cohort.name}`)}
        {teamSelector}
        <div className="rounded-xl border border-border-light bg-surface shadow-xs px-5 py-5 max-w-lg">
          <p className="text-[11px] text-text-secondary mb-3">Your team already has a business:</p>
          <div className="flex items-center gap-3">
            <span className="text-[15px] font-semibold text-text-primary">{existing.name}</span>
            <Chip variant={variant}>{existing.status}</Chip>
          </div>
          <div className="mt-4">
            <Link to="/student"><Button variant="secondary">Back to Dashboard</Button></Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {header("Register Your Business", `Registering for ${team.team.name} · ${team.team.cohort.name}`)}
      {teamSelector}

      <div className="max-w-lg">
        <div className="rounded-xl border border-border-light bg-surface shadow-xs">
          {/* Card header */}
          <div className="px-5 pt-5 pb-4">
            <h2 className="text-[14px] font-semibold text-text-primary leading-tight">Business registration</h2>
            <p className="mt-0.5 text-[11px] text-text-muted">
              Enter your business details to register for approval.
            </p>
          </div>

          {/* Form */}
          <div className="border-t border-border-light px-5 py-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Business name *"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Green Bakes"
                error={formError}
                required
              />
              <Textarea
                label="Description (optional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="What does your business do?"
              />
              {approvedPlan && (
                <div className="status-bg-success rounded-lg border border-success-200 p-3">
                  <p className="text-[12px] font-semibold text-success-700">
                    Approved business plan: {approvedPlan.name}
                  </p>
                  <p className="text-[11px] text-success-700 mt-0.5">
                    This business will be approved automatically.
                  </p>
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <Button type="submit" disabled={saving} className="flex-1">
                  {saving ? "Submitting…" : "Submit for Approval"}
                </Button>
                <Link to="/student">
                  <Button type="button" variant="secondary">Cancel</Button>
                </Link>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
