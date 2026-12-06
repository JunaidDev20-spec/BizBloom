import { useEffect, useState } from "react";
import { api } from "../../lib/api.ts";
import { formatDateTime } from "../../lib/format.ts";
import {
  PageHeader, Card, Badge, Button, Input, Select, Spinner, ErrorBanner, EmptyState, Table, Th, Td, Section, Tr, Thead, Tbody, StatCard, Icon,
} from "../../components/ui.tsx";

interface Program { id: string; name: string }
interface Student { id: string; name: string; username: string }

interface ConsentEvent { id: string; event: string; occurredAt: string; note: string | null }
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
  program: { id: string; name: string };
  student: { id: string; name: string; username: string };
  recordedBy: { name: string };
  verifiedBy: { name: string } | null;
  withdrawnBy: { name: string } | null;
  events: ConsentEvent[];
}

const VERIFICATION_METHODS = [
  "GUARDIAN_CALL",
  "IN_PERSON",
  "ELECTRONIC_DECLARATION",
  "DOCUMENT_REVIEW",
  "OTHER",
] as const;

function ConsentRow({ consent, reload }: { consent: Consent; reload: () => void }) {
  const [method, setMethod] = useState(VERIFICATION_METHODS[0]);
  const [evidence, setEvidence] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const verify = async () => {
    setSaving(true); setError("");
    try {
      await api.post(`/api/consent/${consent.id}/verify`, {
        verificationMethod: method,
        verificationEvidence: evidence.trim(),
      });
      reload();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to verify consent"); }
    finally { setSaving(false); }
  };

  const withdraw = async () => {
    setSaving(true); setError("");
    try {
      await api.post(`/api/consent/${consent.id}/withdraw`, { reason: reason.trim() || "Withdrawn by school" });
      reload();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to withdraw consent"); }
    finally { setSaving(false); }
  };

  const statusConfig = {
    VERIFIED: { color: "green" as const, label: "Verified" },
    RECORDED: { color: "yellow" as const, label: "Recorded" },
    WITHDRAWN: { color: "red" as const, label: "Withdrawn" },
  } as const;

  const config = statusConfig[consent.status];

  return (
    <Tr hover>
      <Td>
        <span className="font-medium text-text-primary">{consent.student.name}</span>
        <div className="text-[11px] text-text-muted">{consent.program.name}</div>
      </Td>
      <Td><Badge color={config.color} variant="dot">{config.label}</Badge></Td>
      <Td>
        <span className="font-mono text-table">{consent.policyVersion}</span>
        <div className="text-[11px] text-text-muted">{consent.verificationMethod ?? "not verified"}</div>
      </Td>
      <Td>{formatDateTime(consent.recordedAt)}</Td>
      <Td align="right">
        <div className="flex items-center justify-end gap-2">
          {consent.status === "RECORDED" && (
            <div className="space-y-2 w-72">
              <Select label="Method" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                {VERIFICATION_METHODS.map((m) => <option key={m} value={m}>{m.replace(/_/g, " ")}</option>)}
              </Select>
              <Input value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="Evidence reference (required)" />
              <Button size="sm" onClick={() => void verify()} disabled={saving || !evidence.trim()}>Verify</Button>
            </div>
          )}
          {consent.status !== "WITHDRAWN" && (
            <div className="space-y-2 w-72">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Withdrawal reason" />
              <Button size="sm" variant="danger" onClick={() => void withdraw()} disabled={saving}>Withdraw</Button>
            </div>
          )}
          {consent.status === "WITHDRAWN" && (
            <span className="text-[11px] text-text-muted">{consent.withdrawalReason}</span>
          )}
          {error && <p className="text-[11px] text-danger-600">{error}</p>}
        </div>
      </Td>
    </Tr>
  );
}

export default function AdminConsent() {
  const [consents, setConsents] = useState<Consent[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [programId, setProgramId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [policyVersion, setPolicyVersion] = useState("");

  const load = () => {
    Promise.all([
      api.get<Consent[]>("/api/consent"),
      api.get<Program[]>("/api/admin/programs"),
      api.get<Student[]>("/api/admin/students"),
    ])
      .then(([c, p, s]) => {
        setConsents(c);
        setPrograms(p);
        setStudents(s);
        setProgramId((prev) => prev || p[0]?.id || "");
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const record = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setFormError("");
    try {
      await api.post("/api/consent", {
        programId,
        studentId,
        purpose: purpose.trim(),
        policyVersion: policyVersion.trim(),
      });
      setStudentId(""); setPurpose(""); setPolicyVersion("");
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to record consent");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner className="mt-20" size="lg" />;
  if (error) return <ErrorBanner message={error} />;

  const statusCounts = {
    RECORDED: consents.filter((c) => c.status === "RECORDED").length,
    VERIFIED: consents.filter((c) => c.status === "VERIFIED").length,
    WITHDRAWN: consents.filter((c) => c.status === "WITHDRAWN").length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guardian consent"
        description="Consent records are school-scoped and preserve complete withdrawal history."
      />

      <Section title="Status summary" description={`${consents.length} record${consents.length !== 1 ? "s" : ""} tracked.`} className="mb-6">
        <div className="grid gap-4 md:grid-cols-3">
          <StatCard label="Verified" value={statusCounts.VERIFIED} color="text-success-600" icon={<Icon path="check" size={18} className="ml-3" />} />
          <StatCard label="Recorded" value={statusCounts.RECORDED} color="text-warning-600" icon={<Icon path="clock" size={18} className="ml-3" />} />
          <StatCard label="Withdrawn" value={statusCounts.WITHDRAWN} color="text-danger-600" icon={<Icon path="x" size={18} className="ml-3" />} />
        </div>
      </Section>

      <Section title="Record new consent" description="Capture guardian consent for a student program." className="mb-6">
        <Card>
          <form onSubmit={record} className="p-4 md:p-5 space-y-4">
            <div className="grid gap-4 md:grid-cols-4">
              <Select label="Program" value={programId} onChange={(e) => setProgramId(e.target.value)} required>
                {programs.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}
              </Select>
              <Select label="Student" value={studentId} onChange={(e) => setStudentId(e.target.value)} required>
                <option value="">Select student</option>
                {students.map((student) => <option key={student.id} value={student.id}>{student.name} (@{student.username})</option>)}
              </Select>
              <Input label="Purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} required />
              <Input label="Policy version" value={policyVersion} onChange={(e) => setPolicyVersion(e.target.value)} required />
            </div>
            {formError && <ErrorBanner message={formError} />}
            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={saving} className="w-full md:w-auto min-w-[160px]">{saving ? "Recording…" : "Record consent"}</Button>
            </div>
          </form>
        </Card>
      </Section>

      <Section title={`${consents.length} record${consents.length !== 1 ? "s" : ""}`} description="Consent records with full verification and withdrawal history.">
        {consents.length === 0 ? (
          <EmptyState
            title="No consent records"
            description="Records appear after administrators or assigned teachers record consent for students."
            size="compact"
          />
        ) : (
          <Card>
            <Table density="comfortable">
              <Thead>
                <Tr>
                  <Th>Student / Program</Th>
                  <Th>Status</Th>
                  <Th>Policy / Method</Th>
                  <Th>Recorded</Th>
                  <Th align="right">Actions</Th>
                </Tr>
              </Thead>
              <Tbody>
                {consents.map((consent) => <ConsentRow key={consent.id} consent={consent} reload={load} />)}
              </Tbody>
            </Table>
          </Card>
        )}
      </Section>
    </div>
  );
}
