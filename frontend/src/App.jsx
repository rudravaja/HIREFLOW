import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { InternPortalProtectedRoute } from './routes/InternPortalProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { InternshipPortalLayout } from './components/layout/InternshipPortalLayout';

import { LoginPage } from './pages/auth/LoginPage';
import { VerifyOtpPage } from './pages/auth/VerifyOtpPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { SetPasswordPage } from './pages/auth/SetPasswordPage';
import { CareersPage } from './pages/public/CareersPage';
import { ApplyPage } from './pages/public/ApplyPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { CandidatesPage } from './pages/candidates/CandidatesPage';
import { CandidateDetailPage } from './pages/candidates/CandidateDetailPage';
import { PipelinePage } from './pages/candidates/PipelinePage';
import { JobsPage } from './pages/jobs/JobsPage';
import { InterviewsPage } from './pages/interviews/InterviewsPage';
import { DepartmentsPage } from './pages/departments/DepartmentsPage';
import { InternshipsPage } from './pages/internships/InternshipsPage';
import { InternshipDetailPage } from './pages/internships/InternshipDetailPage';
import { EmployeesPage } from './pages/employees/EmployeesPage';
import { ReportsPage } from './pages/reports/ReportsPage';
import { ActivityLogsPage } from './pages/reports/ActivityLogsPage';
import { UsersPage } from './pages/settings/UsersPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { ProfilePage } from './pages/settings/ProfilePage';
import { AdminInternshipWorkspacePage } from './pages/internPortal/AdminInternshipWorkspacePage';
import { InternFullProfilePage } from './pages/internPortal/InternFullProfilePage';
import { MentorDashboardPage } from './pages/internPortal/MentorDashboardPage';
import { MentorInternsPage } from './pages/internPortal/MentorInternsPage';
import { InternDashboardPage } from './pages/internPortal/InternDashboardPage';
import { MyMentorPage } from './pages/internPortal/MyMentorPage';
import { InternTasksPage } from './pages/internPortal/InternTasksPage';
import { InternTaskDetailPage } from './pages/internPortal/InternTaskDetailPage';
import { DailyWorkLogsPage } from './pages/internPortal/DailyWorkLogsPage';
import { SubmissionsReviewsPage } from './pages/internPortal/SubmissionsReviewsPage';
import { EvaluationsPage } from './pages/internPortal/EvaluationsPage';
import { InternshipActivityPage } from './pages/internPortal/InternshipActivityPage';
import { InternManagementPortalPage } from './pages/internPortal/InternManagementPortalPage';
import { InternManagementLoginPage } from './pages/internPortal/InternManagementLoginPage';
import { InternForcePasswordChangePage } from './pages/internPortal/InternForcePasswordChangePage';

function HomeRedirect() {
  return <Navigate to="/admin/dashboard" replace />;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/admin/login" element={<LoginPage />} />
              <Route path="/login" element={<Navigate to="/admin/login" replace />} />
              <Route path="/verify-otp" element={<VerifyOtpPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/set-password" element={<SetPasswordPage />} />
              <Route path="/careers" element={<CareersPage />} />
              <Route path="/apply/:jobId" element={<ApplyPage />} />

              {/* Separate Intern Management System */}
              <Route path="/intern/login" element={<Navigate to="/intern-management/login/intern" replace />} />
              <Route path="/intern/dashboard" element={<Navigate to="/intern-management/intern/dashboard" replace />} />
              <Route path="/intern-management" element={<InternManagementPortalPage />} />
              <Route path="/intern-management/login/:portalRole" element={<InternManagementLoginPage />} />

              {/* Forced first-login password change for newly created intern accounts */}
              <Route element={<InternPortalProtectedRoute allowedRoles={['intern']} allowMustChangePassword />}>
                <Route path="/intern-management/intern/change-password" element={<InternForcePasswordChangePage />} />
              </Route>

              {/* Protected Intern Management Portals */}
              <Route element={<InternshipPortalLayout />}>
                {/* Guide Portal */}
                <Route element={<InternPortalProtectedRoute allowedRoles={['guide']} />}>
                  <Route path="/intern-management/guide/dashboard" element={<AdminInternshipWorkspacePage defaultSection="overview" />} />
                  <Route path="/intern-management/guide/interns" element={<AdminInternshipWorkspacePage defaultSection="interns" />} />
                  <Route path="/intern-management/guide/interns/:internshipId" element={<InternFullProfilePage />} />
                  <Route path="/intern-management/guide/mentors" element={<AdminInternshipWorkspacePage defaultSection="mentors" />} />
                  <Route path="/intern-management/guide/assignments" element={<AdminInternshipWorkspacePage defaultSection="assignments" />} />
                  <Route path="/intern-management/guide/tasks" element={<InternTasksPage />} />
                  <Route path="/intern-management/guide/tasks/:id" element={<InternTaskDetailPage />} />
                  <Route path="/intern-management/guide/reports" element={<DailyWorkLogsPage />} />
                  <Route path="/intern-management/guide/submissions" element={<SubmissionsReviewsPage />} />
                  <Route path="/intern-management/guide/performance" element={<AdminInternshipWorkspacePage defaultSection="reports" />} />
                  <Route path="/intern-management/guide/activity" element={<InternshipActivityPage />} />
                  <Route path="/intern-management/guide/profile" element={<ProfilePage />} />
                </Route>

                {/* Mentor Portal */}
                <Route element={<InternPortalProtectedRoute allowedRoles={['mentor']} />}>
                  <Route path="/intern-management/mentor/dashboard" element={<MentorDashboardPage />} />
                  <Route path="/intern-management/mentor/interns" element={<MentorInternsPage />} />
                  <Route path="/intern-management/mentor/interns/:internshipId" element={<InternFullProfilePage />} />
                  <Route path="/intern-management/mentor/tasks" element={<InternTasksPage />} />
                  <Route path="/intern-management/mentor/tasks/:id" element={<InternTaskDetailPage />} />
                  <Route path="/intern-management/mentor/reviews" element={<SubmissionsReviewsPage />} />
                  <Route path="/intern-management/mentor/reports" element={<DailyWorkLogsPage />} />
                  <Route path="/intern-management/mentor/evaluations" element={<EvaluationsPage />} />
                  <Route path="/intern-management/mentor/profile" element={<ProfilePage />} />
                </Route>

                {/* Intern Portal */}
                <Route element={<InternPortalProtectedRoute allowedRoles={['intern']} />}>
                  <Route path="/intern-management/intern/dashboard" element={<InternDashboardPage />} />
                  <Route path="/intern-management/intern/mentor" element={<MyMentorPage />} />
                  <Route path="/intern-management/intern/tasks" element={<InternTasksPage />} />
                  <Route path="/intern-management/intern/tasks/:id" element={<InternTaskDetailPage />} />
                  <Route path="/intern-management/intern/reports" element={<DailyWorkLogsPage />} />
                  <Route path="/intern-management/intern/submissions" element={<SubmissionsReviewsPage />} />
                  <Route path="/intern-management/intern/feedback" element={<EvaluationsPage />} />
                  <Route path="/intern-management/intern/profile" element={<ProfilePage />} />
                </Route>
              </Route>

              <Route element={<ProtectedRoute allowedRoles={['admin', 'recruiter', 'interviewer']} />}>
                <Route element={<AppLayout />}>
                  <Route path="/" element={<HomeRedirect />} />
                  <Route path="/admin/dashboard" element={<DashboardPage />} />
                  <Route path="/candidates" element={<CandidatesPage />} />
                  <Route path="/candidates/:id" element={<CandidateDetailPage />} />
                  <Route path="/jobs" element={<JobsPage />} />
                  <Route path="/interviews" element={<InterviewsPage />} />
                  <Route path="/profile" element={<ProfilePage />} />

                  {/* Admin & Recruiter Routes (Main Recruitment AppLayout) */}
                  <Route element={<ProtectedRoute allowedRoles={['admin', 'recruiter']} />}>
                    <Route path="/admin/intern-management" element={<AdminInternshipWorkspacePage defaultSection="overview" />} />
                    <Route path="/pipeline" element={<PipelinePage />} />
                    <Route path="/departments" element={<DepartmentsPage />} />
                    <Route path="/internships" element={<InternshipsPage />} />
                    <Route path="/internships/:id" element={<InternshipDetailPage />} />
                    <Route path="/reports" element={<ReportsPage />} />
                    <Route path="/activity-logs" element={<ActivityLogsPage />} />
                  </Route>

                  {/* Admin-Only Routes */}
                  <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                    <Route path="/employees" element={<EmployeesPage />} />
                    <Route path="/users" element={<UsersPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/admin/login" replace />} />
            </Routes>
          </BrowserRouter>
          <Toaster richColors position="top-right" />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
