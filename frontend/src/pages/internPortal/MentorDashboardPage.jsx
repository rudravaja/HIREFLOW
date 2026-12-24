import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  ClipboardList,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Send,
  Plus,
  Eye,
  BookOpen,
  UserCheck,
} from 'lucide-react';
import { api } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { AssignTaskModal } from './AssignTaskModal';

export const MentorDashboardPage = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [assignOpen, setAssignOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['mentor-dashboard'],
    queryFn: async () => (await api.get('/intern-portal/mentor/dashboard')).data.data,
    refetchInterval: 15000,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Mentor Dashboard" subtitle="Loading your assigned interns and tasks..." />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  const k = data?.kpis || {};
  const internships = data?.internships || [];
  const pendingSubmissions = data?.pendingSubmissions || [];
  const pendingDailyLogs = data?.pendingDailyLogs || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mentor Dashboard"
        subtitle="Manage your assigned interns, assign tasks, review submissions, and monitor daily work logs"
        actions={
          <button
            type="button"
            onClick={() => setAssignOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> Assign New Task
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <DashboardCard title="Assigned Interns" value={k.totalAssignedInterns ?? 0} icon={Users} accentColor="indigo" onClick={() => navigate('/intern-management/mentor/interns')} />
        <DashboardCard title="Active Interns" value={k.activeInterns ?? 0} icon={UserCheck} accentColor="emerald" onClick={() => navigate('/intern-management/mentor/interns')} />
        <DashboardCard title="Tasks Assigned" value={k.tasksAssigned ?? 0} icon={ClipboardList} accentColor="sky" onClick={() => navigate('/intern-management/mentor/tasks')} />
        <DashboardCard title="Tasks In Progress" value={k.tasksInProgress ?? 0} icon={Send} accentColor="violet" onClick={() => navigate('/intern-management/mentor/tasks')} />
        <DashboardCard title="Pending Reviews" value={k.pendingReviews ?? 0} icon={Eye} accentColor="amber" onClick={() => navigate('/intern-management/mentor/reviews')} />
        <DashboardCard title="Completed Tasks" value={k.completedTasks ?? 0} icon={CheckCircle2} accentColor="emerald" onClick={() => navigate('/intern-management/mentor/tasks')} />
        <DashboardCard title="Overdue Tasks" value={k.overdueTasks ?? 0} icon={AlertTriangle} accentColor="rose" onClick={() => navigate('/intern-management/mentor/tasks')} />
        <DashboardCard title="Daily Logs to Review" value={pendingDailyLogs.length} icon={BookOpen} accentColor="indigo" onClick={() => navigate('/intern-management/mentor/reports')} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">Submissions Waiting for Review</h2>
            <button type="button" onClick={() => navigate('/intern-management/mentor/reviews')} className="text-xs font-medium text-indigo-600 hover:underline dark:text-[#818CF8]">
              View all
            </button>
          </div>
          {pendingSubmissions.length === 0 ? (
            <EmptyState title="All caught up" description="No task submissions awaiting review." />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#27272A]">
              {pendingSubmissions.map((sub) => (
                <div
                  key={sub._id}
                  onClick={() => navigate(`/intern-management/mentor/tasks/${sub.taskId._id}`)}
                  className="flex cursor-pointer items-center justify-between py-3 transition hover:bg-slate-50/70 dark:hover:bg-[#18181B]/60"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                      {sub.taskId?.title}{' '}
                      <span className="font-mono text-xs text-indigo-600 dark:text-[#818CF8]">
                        ({sub.taskId?.taskCode} · v{sub.version})
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                      By {sub.internId?.name} · {new Date(sub.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <StatusBadge status={sub.taskId?.priority} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              My Assigned Interns ({internships.length})
            </h2>
            <button type="button" onClick={() => navigate('/intern-management/mentor/interns')} className="text-xs font-medium text-indigo-600 hover:underline dark:text-[#818CF8]">
              Open directory
            </button>
          </div>
          {internships.length === 0 ? (
            <EmptyState title="No interns assigned" description="Interns assigned to you by HR Admin will appear here." />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#27272A]">
              {internships.map((intern) => (
                <div
                  key={intern._id}
                  onClick={() => navigate(`/intern-management/mentor/interns/${intern._id}`)}
                  className="flex cursor-pointer items-center justify-between py-3 transition hover:bg-slate-50/70 dark:hover:bg-[#18181B]/60"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                      {intern.candidateId?.fullName || intern.internUserId?.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                      {intern.positionId?.title} · {intern.departmentId?.name} · {intern.metrics?.overallProgress ?? 0}% progress
                    </p>
                  </div>
                  <StatusBadge status={intern.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">Daily Work Reports Awaiting Review</h2>
          <button type="button" onClick={() => navigate('/intern-management/mentor/reports')} className="text-xs font-medium text-indigo-600 hover:underline dark:text-[#818CF8]">
            Open journal
          </button>
        </div>
        {pendingDailyLogs.length === 0 ? (
          <EmptyState title="No unreviewed daily reports" description="Submitted daily logs from your interns appear here." />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#27272A]">
            {pendingDailyLogs.map((log) => (
              <div
                key={log._id}
                onClick={() => navigate('/intern-management/mentor/reports')}
                className="flex cursor-pointer flex-col justify-between gap-2 py-3 transition hover:bg-slate-50/70 dark:hover:bg-[#18181B]/60 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                    {log.internId?.name} — <span className="tabular-nums">{log.reportDate}</span>
                  </p>
                  <p className="line-clamp-1 text-xs text-slate-500 dark:text-[#A1A1AA]">{log.workSummary}</p>
                </div>
                <StatusBadge status={log.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      <AssignTaskModal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        internships={internships}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['intern-tasks'] });
        }}
      />
    </div>
  );
};
