import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import {
  PageHeader, Card, CardHeader, Button, Select, Spinner, ErrorBanner, EmptyState, Section, Badge,
} from "../../components/ui.tsx";

interface Program {
  id: string;
  name: string;
  status: string;
  startDate: string;
  endDate: string;
  description: string | null;
  participationRules: string | null;
  schoolPolicy: string | null;
  requireGuardianConsent: boolean;
  academicYear: { id: string; name: string };
}
interface Person { id: string; name: string; username: string }
interface Assignment { id: string; teacher: Person }
interface Enrollment { id: string; status: string; student: Person; enrolledAt: string; withdrawnAt: string | null }
interface Cohort { id: string; name: string }
interface Team { id: string; name: string; cohortId: string }

export default function ProgramDetail() {
  const { id = "" } = useParams();
  const [program, setProgram] = useState<Program | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [teachers, setTeachers] = useState<Person[]>([]);
  const [students, setStudents] = useState<Person[]>([]);
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [cohortId, setCohortId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [inviteToken, setInviteToken] = useState("");

  const load = useCallback(() => {
    if (!id) return;
    Promise.all([
      api.get<Program>(`/api/admin/programs/${id}`),
      api.get<Assignment[]>(`/api/admin/programs/${id}/assignments`),
      api.get<Enrollment[]>(`/api/admin/programs/${id}/enrollments`),
      api.get<Person[]>(`/api/admin/programs/${id}/teachers`),
      api.get<Person[]>(`/api/admin/programs/${id}/students`),
      api.get<Cohort[]>("/api/cohorts"),
    ])
      .then(([p, a, e, t, s, c]) => {
        setProgram(p); setAssignments(a); setEnrollments(e); setTeachers(t); setStudents(s); setCohorts(c);
        if (c.length > 0) {
          setCohortId(c[0].id);
          api.get<Team[]>(`/api/cohorts/${c[0].id}/teams`).then((tm) => setTeams(tm));
        }
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  const loadTeams = useCallback(() => {
    if (!cohortId) { setTeams([]); return; }
    api.get<Team[]>(`/api/cohorts/${cohortId}/teams`).then((tm) => setTeams(tm));
  }, [cohortId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = setTimeout(() => loadTeams(), 0);
    return () => clearTimeout(t);
  }, [cohortId, loadTeams]);

  const assign = async () => {
    if (!teacherId) return;
    setError("");
    try {
      await api.post(`/api/admin/programs/${id}/assignments`, { teacherId });
      setTeacherId(""); load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to assign teacher"); }
  };

  const remove = async (assignmentId: string) => {
    setError("");
    try {
      await api.delete(`/api/admin/programs/${id}/assignments/${assignmentId}`);
      load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to remove assignment"); }
  };

  const enroll = async () => {
    if (!studentId) return;
    setError("");
    try {
      await api.post(`/api/admin/programs/${id}/enrollments`, { studentId });
      setStudentId(""); load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to enroll student"); }
  };

  const withdraw = async (enrollmentId: string) => {
    setError("");
    try {
      await api.post(`/api/admin/programs/${id}/enrollments/${enrollmentId}/withdraw`);
      load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to withdraw enrollment"); }
  };

  const invite = async () => {
    if (!cohortId) return;
    setError(""); setInviteToken("");
    try {
      const result = await api.post<{ token: string; invitation: { cohortId: string; teamId: string | null } }>(
        `/api/admin/programs/${id}/invitations`,
        { cohortId, teamId: teamId || undefined, expiresInHours: 72 },
      );
      setInviteToken(result.token);
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to create invitation"); }
  };

  if (loading) return <Spinner className="mt-20" size="lg" />;
  if (!program) return <ErrorBanner message={error || "Program not found"} />;

  const activeEnrollments = enrollments.filter((e) => e.status === "ACTIVE");
  const statusColor = program.status === "ACTIVE" ? "green" : program.status === "DRAFT" ? "yellow" : "slate";

  return (
    <div className="space-y-6">
      <PageHeader
        title={program.name}
        description={`${program.academicYear.name} · ${formatDate(program.startDate)} – ${formatDate(program.endDate)}`}
        action={<Link to="/admin/programs"><Button variant="outline">Back to programs</Button></Link>}
      />
      {error && <ErrorBanner message={error} className="mb-6" />}

      <div className="flex items-center gap-3 mb-4">
        <Badge color={statusColor as "green" | "yellow" | "slate"} variant="dot">{program.status}</Badge>
        <span className="text-sm text-text-muted">Guardian consent: {program.requireGuardianConsent ? "Required" : "Not required"}</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Section title="Teacher assignments" description="Overseeing educators for this program." className="lg:col-span-4">
          <Card>
            <CardHeader title={assignments.length ? `${assignments.length} assigned` : "No teachers assigned"} />
            <div className="p-4 space-y-3">
              <div className="flex gap-2">
                <Select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="flex-1">
                  <option value="">Select teacher</option>
                  {teachers.filter((t) => !assignments.some((a) => a.teacher.id === t.id)).map((t) => <option key={t.id} value={t.id}>{t.name} (@{t.username})</option>)}
                </Select>
                <Button onClick={() => void assign()} disabled={!teacherId}>Assign</Button>
              </div>
              {assignments.length === 0 ? (
                <EmptyState title="No teachers assigned" description="Assign teachers to oversee this program." size="compact" />
              ) : (
                <ul className="divide-y divide-border-light">
                  {assignments.map((a) => (
                    <li key={a.id} className="flex items-center justify-between py-2 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="text-text-primary">{a.teacher.name}</span>
                        <span className="text-[11px] text-text-muted">@{a.teacher.username}</span>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => void remove(a.id)}>Remove</Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </Section>

        <Section title="Student enrollment" description="Enrolled learners in this program." className="lg:col-span-4">
          <Card>
            <CardHeader title={activeEnrollments.length ? `${activeEnrollments.length} enrolled` : "No active enrollments"} />
            <div className="p-4 space-y-3">
              <div className="flex gap-2">
                <Select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="flex-1">
                  <option value="">Select student</option>
                  {students.filter((s) => !activeEnrollments.some((e) => e.student.id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name} (@{s.username})</option>)}
                </Select>
                <Button onClick={() => void enroll()} disabled={!studentId}>Enroll</Button>
              </div>
              {activeEnrollments.length === 0 ? (
                <EmptyState title="No active enrollments" description="Enrolled students can create business plans and register businesses." size="compact" />
              ) : (
                <ul className="divide-y divide-border-light">
                  {activeEnrollments.map((e) => (
                    <li key={e.id} className="flex items-center justify-between py-2 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="text-text-primary">{e.student.name}</span>
                        <span className="text-[11px] text-text-muted">@{e.student.username} · Enrolled {formatDate(e.enrolledAt)}</span>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => void withdraw(e.id)}>Withdraw</Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </Section>

        <Section title="Student invitations" description="Invite students to self-register into this program." className="lg:col-span-4">
          <Card>
            <CardHeader title="Create invitation" action={<Button size="sm" onClick={() => void invite()}>Create invitation</Button>} />
            <div className="p-4 space-y-3">
              <div className="flex gap-2 flex-wrap">
                <Select label="Cohort" value={cohortId} onChange={(e) => setCohortId(e.target.value)} required className="min-w-[200px]">
                  <option value="">Select cohort</option>
                  {cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
                <Select label="Team (optional)" value={teamId} onChange={(e) => setTeamId(e.target.value)} className="min-w-[200px]">
                  <option value="">No team (student assigned later)</option>
                  {teams.filter((t) => t.cohortId === cohortId).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              </div>
              {inviteToken ? (
                <div className="rounded-lg border border-success-200 bg-success-50 p-4">
                  <p className="font-medium text-success-800">Invitation created successfully</p>
                  <p className="mt-1 break-all font-mono text-[11px] text-success-900">{inviteToken}</p>
                  <p className="mt-1 text-[11px] text-success-700">Share this token once. It expires in 72 hours.</p>
                </div>
              ) : (
                <EmptyState title="No invitation generated" description="Select a cohort and create an invitation for student self-registration." size="compact" />
              )}
            </div>
          </Card>
        </Section>

        <Section title="Program settings" description="Configuration details." className="lg:col-span-12">
          <Card>
            <CardHeader title="Configuration" />
            <div className="grid gap-4 p-4 text-sm md:grid-cols-2">
              <div className="col-span-2">
                <p className="text-text-muted">Description</p>
                <p className="mt-1 text-text-primary">{program.description || "—"}</p>
              </div>
              <div>
                <p className="text-text-muted">Guardian consent</p>
                <p className="mt-1 text-text-primary">{program.requireGuardianConsent ? "Required" : "Not required"}</p>
              </div>
              <div className="col-span-2">
                <p className="text-text-muted">Participation rules</p>
                <p className="mt-1 text-text-primary">{program.participationRules || "—"}</p>
              </div>
              <div className="col-span-2">
                <p className="text-text-muted">School policy</p>
                <p className="mt-1 text-text-primary">{program.schoolPolicy || "—"}</p>
              </div>
            </div>
          </Card>
        </Section>
      </div>
    </div>
  );
}
