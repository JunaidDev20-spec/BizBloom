import { useEffect, useState } from "react";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import {
  PageHeader,
  Card,
  Button,
  Input,
  Badge,
  Spinner,
  ErrorBanner,
  EmptyState,
  Icon,
} from "../../components/ui.tsx";
import { cn } from "../../lib/cn.ts";

interface AcademicYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: "UPCOMING" | "ACTIVE" | "COMPLETED";
  _count: { programs: number; businesses: number };
}

const STATUS_CONFIG: Record<
  AcademicYear["status"],
  { color: "green" | "yellow" | "slate"; label: string; iconPath: string }
> = {
  ACTIVE:    { color: "green",  label: "Active",    iconPath: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
  UPCOMING:  { color: "yellow", label: "Upcoming",  iconPath: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" },
  COMPLETED: { color: "slate",  label: "Completed", iconPath: "M5 13l4 4L19 7" },
};

export default function AcademicYears() {
  const [years, setYears]       = useState<AcademicYear[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving]     = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);

  // Form state
  const [name, setName]           = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate]     = useState("");

  const load = () => {
    api
      .get<AcademicYear[]>("/api/admin/academic-years")
      .then(setYears)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      await api.post("/api/admin/academic-years", {
        name: name.trim(),
        startDate: new Date(startDate).toISOString(),
        endDate:   new Date(endDate).toISOString(),
      });
      setName(""); setStartDate(""); setEndDate("");
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create academic year");
    } finally {
      setSaving(false);
    }
  };

  const activate = async (id: string) => {
    setActivatingId(id);
    setError("");
    try {
      await api.post(`/api/admin/academic-years/${id}/activate`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to activate academic year");
    } finally {
      setActivatingId(null);
    }
  };

  if (loading) return <Spinner className="mt-20" size="lg" />;

  const activeYear  = years.find((y) => y.status === "ACTIVE");
  const otherYears  = years.filter((y) => y.status !== "ACTIVE");

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb="School Management"
        title="Academic years"
        description="One year may be active at a time. Programs and enrollments are scoped to the active year."
      />

      {error && <ErrorBanner message={error} className="mb-2" />}

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">

        {/* ── Year list ──────────────────────────────────────────────────── */}
        <div className="space-y-3">

          {/* Active year — featured card */}
          {activeYear && (
            <Card className="p-0 overflow-hidden border-brand-200">
              {/* Top accent stripe */}
              <div className="h-1 w-full bg-brand-500" />
              <div className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-semibold text-text-primary truncate">
                        {activeYear.name}
                      </h2>
                      <Badge color="green" variant="dot">Active</Badge>
                    </div>
                    <p className="mt-1 text-sm text-text-muted">
                      {formatDate(activeYear.startDate)} – {formatDate(activeYear.endDate)}
                    </p>
                    <div className="mt-3 flex items-center gap-4 text-[11px] text-text-muted">
                      <span className="flex items-center gap-1.5">
                        <Icon path="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" size={12} />
                        {activeYear._count.programs} program{activeYear._count.programs !== 1 ? "s" : ""}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Icon path="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" size={12} />
                        {activeYear._count.businesses} business{activeYear._count.businesses !== 1 ? "es" : ""}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Other years */}
          {otherYears.length === 0 && !activeYear ? (
            <Card className="p-0">
              <EmptyState
                title="No academic years yet"
                description="Create your first academic year to begin organising programs and enrollments."
                size="compact"
                icon={
                  <Icon
                    path="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 002 2v12a2 2 0 002 2z"
                    size={22}
                    className="text-text-muted"
                  />
                }
              />
            </Card>
          ) : (
            otherYears.length > 0 && (
              <Card className="p-0">
                <div className="divide-y divide-border-light">
                  {otherYears.map((year) => {
                    const cfg = STATUS_CONFIG[year.status];
                    const isActivating = activatingId === year.id;
                    return (
                      <div
                        key={year.id}
                        className={cn(
                          "flex items-center justify-between gap-4 px-5 py-4",
                          "hover:bg-surface-50 transition-colors duration-150",
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-medium text-text-primary truncate">{year.name}</p>
                            <Badge color={cfg.color} variant="dot">{cfg.label}</Badge>
                          </div>
                          <p className="mt-0.5 text-[11px] text-text-muted">
                            {formatDate(year.startDate)} – {formatDate(year.endDate)}
                            {" · "}
                            {year._count.programs} program{year._count.programs !== 1 ? "s" : ""}
                            {" · "}
                            {year._count.businesses} business{year._count.businesses !== 1 ? "es" : ""}
                          </p>
                        </div>

                        {year.status === "UPCOMING" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isActivating}
                            onClick={() => void activate(year.id)}
                            className="shrink-0"
                          >
                            {isActivating ? (
                              <Spinner size="sm" />
                            ) : (
                              <>
                                <Icon path="M5 13l4 4L19 7" size={12} />
                                Activate
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            )
          )}
        </div>

        {/* ── Create form ────────────────────────────────────────────────── */}
        <div>
          <Card className="p-5">
            <h2 className="text-card-heading mb-4">Create academic year</h2>
            <form onSubmit={create} className="space-y-4">
              <Input
                label="Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 2026 – 2027"
                required
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Start date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
                <Input
                  label="End date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </div>

              {formError && (
                <ErrorBanner message={formError} />
              )}

              <Button
                type="submit"
                disabled={saving}
                className="w-full"
              >
                {saving ? (
                  <><Spinner size="sm" /> Creating…</>
                ) : (
                  <><Icon path="M12 5v14M5 12h14" size={14} /> Create year</>
                )}
              </Button>
            </form>

            {/* Help text */}
            <p className="mt-4 text-[11px] text-text-muted border-t border-border-light pt-4 leading-relaxed">
              Only one year can be active at a time. Activating a new year does
              not affect existing programs or businesses from previous years.
            </p>
          </Card>
        </div>

      </div>
    </div>
  );
}
