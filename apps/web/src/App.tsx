import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./lib/auth.tsx";
import { BusinessProvider } from "./lib/business-provider.tsx";
import { useAuth } from "./lib/useAuth.ts";
import { Layout } from "./components/Layout.tsx";
import { Spinner } from "./components/ui.tsx";
import Login from "./pages/Login.tsx";
import TeacherDashboard from "./pages/teacher/Dashboard.tsx";
import Cohorts from "./pages/teacher/Cohorts.tsx";
import CohortDetail from "./pages/teacher/CohortDetail.tsx";
import Approvals from "./pages/teacher/Approvals.tsx";
import TeacherBusinessDetail from "./pages/teacher/BusinessDetail.tsx";
import StudentDashboard from "./pages/student/Dashboard.tsx";
import RegisterBusiness from "./pages/student/RegisterBusiness.tsx";
import Products from "./pages/student/Products.tsx";
import RecordSale from "./pages/student/RecordSale.tsx";
import RecordExpense from "./pages/student/RecordExpense.tsx";
import Financials from "./pages/student/Financials.tsx";
import Transactions from "./pages/student/Transactions.tsx";
import StudentReversalRequests from "./pages/student/ReversalRequests.tsx";
import TeacherReversalRequests from "./pages/teacher/ReversalRequests.tsx";
import TeacherPrograms from "./pages/teacher/Programs.tsx";
import TeacherBusinessPlans from "./pages/teacher/BusinessPlans.tsx";
import AdminDashboard from "./pages/admin/Dashboard.tsx";
import AdminAcademicYears from "./pages/admin/AcademicYears.tsx";
import AdminPrograms from "./pages/admin/Programs.tsx";
import AdminProgramDetail from "./pages/admin/ProgramDetail.tsx";
import AdminProposals from "./pages/admin/Proposals.tsx";
import AdminConsent from "./pages/admin/Consent.tsx";
import StudentBusinessPlan from "./pages/student/BusinessPlan.tsx";
import StudentConsent from "./pages/student/Consent.tsx";

function ProtectedLayout() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner className="min-h-screen" />;
   if (!user) return <Navigate to="/login" replace />;
    return (
      <BusinessProvider>
        <Layout />
      </BusinessProvider>
    );
}

function RoleRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner className="min-h-screen" />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "ADMIN" ? "/admin" : user.role === "TEACHER" ? "/teacher" : "/student"} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedLayout />}>
            <Route path="/" element={<RoleRedirect />} />
            <Route path="/teacher" element={<TeacherDashboard />} />
            <Route path="/teacher/cohorts" element={<Cohorts />} />
            <Route path="/teacher/cohorts/:id" element={<CohortDetail />} />
            <Route path="/teacher/approvals" element={<Approvals />} />
            <Route path="/teacher/reversal-requests" element={<TeacherReversalRequests />} />
            <Route path="/teacher/businesses/:id" element={<TeacherBusinessDetail />} />
            <Route path="/teacher/programs" element={<TeacherPrograms />} />
            <Route path="/teacher/business-plans" element={<TeacherBusinessPlans />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/academic-years" element={<AdminAcademicYears />} />
            <Route path="/admin/programs" element={<AdminPrograms />} />
            <Route path="/admin/programs/:id" element={<AdminProgramDetail />} />
            <Route path="/admin/proposals" element={<AdminProposals />} />
            <Route path="/admin/consent" element={<AdminConsent />} />
            <Route path="/student" element={<StudentDashboard />} />
            <Route path="/student/register-business" element={<RegisterBusiness />} />
            <Route path="/student/products" element={<Products />} />
            <Route path="/student/sale" element={<RecordSale />} />
            <Route path="/student/expense" element={<RecordExpense />} />
            <Route path="/student/financials" element={<Financials />} />
            <Route path="/student/transactions" element={<Transactions />} />
            <Route path="/student/reversal-requests" element={<StudentReversalRequests />} />
            <Route path="/student/business-plan" element={<StudentBusinessPlan />} />
            <Route path="/student/consent" element={<StudentConsent />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
