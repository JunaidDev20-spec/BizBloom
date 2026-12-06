import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate, formatPaise } from "../../lib/format.ts";
import {
  PageHeader, Card, CardHeader, Badge, Spinner, ErrorBanner, EmptyState, Th, Td, Tr, Section, StatCard, Icon, Button,
} from "../../components/ui.tsx";

interface Plan {
  id: string;
  name: string;
  status: "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "REJECTED";
  submittedAt: string | null;
  reviewedAt: string | null;
  feedback: string | null;
  program: { id: string; name: string };
  student: { id: string; name: string; username: string };
  reviewedBy: { name: string } | null;
  business: { id: string; name: string; status: string } | null;
  estimatedInvestmentPaise: number | null;
  expectedRevenuePaise: number | null;
}

function statusConfig(status: string) {
  const configs: Record<string, { color: "green" | "yellow" | "red" | "slate" | "blue"; label: string }> = {
    APPROVED: { color: "green", label: "Approved" },
    SUBMITTED: { color: "blue", label: "Submitted" },
    CHANGES_REQUESTED: { color: "red", label: "Changes Requested" },
    REJECTED: { color: "red", label: "Rejected" },
    DRAFT: { color: "slate", label: "Draft" },
  };
  return configs[status] || { color: "slate" as const, label: status };
}

export default function AdminProposals() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get<Plan[]>("/api/business-plans")
      .then(setPlans)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner className="mt-20" size="lg" />;
  if (error) return <ErrorBanner message={error} />;

  const stats = {
    total: plans.length,
    submitted: plans.filter((p) => p.status === "SUBMITTED").length,
    approved: plans.filter((p) => p.status === "APPROVED").length,
    rejected: plans.filter((p) => p.status === "REJECTED" || p.status === "CHANGES_REQUESTED").length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business plans"
        description="Institutional oversight of all submitted student business proposals."
        action={
          <div className="flex items-center gap-2 flex-wrap sm:nowrap">
            <Badge color="brand" variant="dot">{stats.submitted} pending</Badge>
          </div>
        }
      />

      <Section title="Overview" description={`${stats.total} plan${stats.total !== 1 ? "s" : ""} tracked across all programs.`} className="mb-6">
        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Total plans" value={stats.total} icon={<Icon path="file" size={18} className="ml-3" />} />
          <StatCard label="Under review" value={stats.submitted} color="text-sky-600" icon={<Icon path="clock" size={18} className="ml-3" />} />
          <StatCard label="Approved" value={stats.approved} color="text-success-600" icon={<Icon path="check" size={18} className="ml-3" />} />
          <StatCard label="Rejected / changes" value={stats.rejected} color="text-danger-600" icon={<Icon path="x" size={18} className="ml-3" />} />
        </div>
      </Section>

      {plans.length === 0 ? (
        <EmptyState
          title="No business plans"
          description="Plans appear here after students submit them for review."
          size="compact"
        />
      ) : (
        <Section title="Review queue" description={`${plans.length} plan${plans.length !== 1 ? "s" : ""} requiring institutional attention.`}>
          <Card>
            <CardHeader title={`${plans.length} plan${plans.length !== 1 ? "s" : ""}`} />
            <div className="overflow-x-auto">
              <table className="w-full text-table">
                <thead>
                  <tr>
                    <Th>Business</Th>
                    <Th>Program</Th>
                    <Th>Student</Th>
                    <Th>Status</Th>
                    <Th align="right">Submitted</Th>
                    <Th align="right">Reviewed by</Th>
                    <Th align="right">Financials</Th>
                    <Th align="right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map((plan) => {
                    const config = statusConfig(plan.status);
                    return (
                      <Tr key={plan.id} hover>
                        <Td>
                          <span className="font-medium text-text-primary truncate max-w-xs">{plan.name}</span>
                          {plan.estimatedInvestmentPaise != null && (
                            <div className="text-[11px] text-text-muted">{formatPaise(plan.estimatedInvestmentPaise)} investment</div>
                          )}
                        </Td>
                        <Td>{plan.program.name}</Td>
                        <Td>
                          <span className="font-medium text-text-primary">{plan.student.name}</span>
                          <div className="text-[11px] text-text-muted">@{plan.student.username}</div>
                        </Td>
                        <Td><Badge color={config.color} variant="dot">{config.label}</Badge></Td>
                        <Td align="right">{plan.submittedAt ? formatDate(plan.submittedAt) : "—"}</Td>
                        <Td align="right" className="text-text-secondary">{plan.reviewedBy?.name ?? "—"}</Td>
                        <Td align="right" className="text-table font-tabular">
                          {plan.expectedRevenuePaise != null ? formatPaise(plan.expectedRevenuePaise) : "—"}
                        </Td>
                        <Td align="right"><Link to="/admin/proposals"><Button size="sm" variant="outline">Review</Button></Link></Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </Section>
      )}
    </div>
  );
}
