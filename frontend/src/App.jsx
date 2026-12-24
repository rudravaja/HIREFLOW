import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';

import { LoginPage } from './pages/auth/LoginPage';
import { VerifyOtpPage } from './pages/auth/VerifyOtpPage';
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

function HomeRedirect() {
  const { user } = useAuth();
  if (user?.role === 'mentor') return <Navigate to="/mentor" replace />;
  if (user?.role === 'intern') return <Navigate to="/intern" replace />;
  return <DashboardPage />;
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
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/verify-otp" element={<VerifyOtpPage />} />
              <Route path="/careers" element={<CareersPage />} />
              <Route path="/apply/:jobId" element={<ApplyPage />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/" element={<HomeRedirect />} />
                  <Route path="/candidates" element={<CandidatesPage />} />
                  <Route path="/candidates/:id" element={<CandidateDetailPage />} />
                  <Route path="/jobs" element={<JobsPage />} />
                  <Route path="/interviews" element={<InterviewsPage />} />
                  <Route path="/profile" element={<ProfilePage />} />

                  {/* Mentor Routes */}
                  <Route element={<ProtectedRoute allowedRoles={['mentor', 'admin']} />}>
                    <Route path="/mentor" element={<MentorDashboardPage />} />
                    <Route path="/mentor/interns" element={<MentorInternsPage />} />
                    <Route path="/mentor/reviews" element={<SubmissionsReviewsPage />} />
                    <Route path="/mentor/evaluations" element={<EvaluationsPage />} />
                  </Route>

                  {/* Intern Routes */}
                  <Route element={<ProtectedRoute allowedRoles={['intern']} />}>
                    <Route path="/intern" element={<InternDashboardPage />} />
                    <Route path="/intern/mentor" element={<MyMentorPage />} />
                    <Route path="/intern/submissions" element={<SubmissionsReviewsPage />} />
                    <Route path="/intern/feedback" element={<EvaluationsPage />} />
                  </Route>

                  {/* Shared Intern Portal Routes */}
                  <Route element={<ProtectedRoute allowedRoles={['admin', 'mentor', 'intern']} />}>
                    <Route path="/intern-tasks" element={<InternTasksPage />} />
                    <Route path="/intern-tasks/:id" element={<InternTaskDetailPage />} />
                    <Route path="/daily-logs" element={<DailyWorkLogsPage />} />
                  </Route>

                  {/* Admin & Recruiter Internship Hub Routes */}
                  <Route element={<ProtectedRoute allowedRoles={['admin', 'recruiter']} />}>
                    <Route path="/internship-overview" element={<AdminInternshipWorkspacePage defaultSection="overview" />} />
                    <Route path="/intern-directory" element={<AdminInternshipWorkspacePage defaultSection="interns" />} />
                    <Route path="/mentor-management" element={<AdminInternshipWorkspacePage defaultSection="mentors" />} />
                    <Route path="/internship-reports" element={<AdminInternshipWorkspacePage defaultSection="reports" />} />
                  </Route>

                  <Route element={<ProtectedRoute allowedRoles={['admin', 'recruiter', 'mentor']} />}>
                    <Route path="/intern-directory/:internshipId" element={<InternFullProfilePage />} />
                  </Route>

                  <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                    <Route path="/mentor-assignments" element={<AdminInternshipWorkspacePage defaultSection="assignments" />} />
                    <Route path="/submissions-reviews" element={<SubmissionsReviewsPage />} />
                  </Route>

                  {/* Admin & Recruiter Routes */}
                  <Route element={<ProtectedRoute allowedRoles={['admin', 'recruiter']} />}>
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

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
          <Toaster richColors position="top-right" />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
