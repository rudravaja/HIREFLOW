import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ClipboardList,
  Clock,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  Send,
  UserCheck,
  MessageSquare,
} from 'lucide-react';
import { api } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';

export const InternDashboardPage = () => {
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['intern-dashboard'],
    queryFn: async () => (await api.get('/intern-portal/intern/dashboard')).data.data,
    refetchInterval: 15000,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Intern Dashboard" subtitle="Loading your tasks, mentor info, and daily updates..." />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  const k = data?.kpis || {};
  const internship = data?.internship;
  const upcomingDeadlines = data?.upcomingDeadlines || [];
  const recentFeedback = data?.recentFeedback || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Intern Dashboard"
        subtitle={
          internship
            ? `${internship.positionId?.title || 'Intern'} · ${internship.departmentId?.name || ''} · Mentor: ${internship.mentorId?.name || 'Unassigned'}`
            : 'Your personal internship workspace'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/intern-management/intern/tasks')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ClipboardList className="h-4 w-4" /> My Tasks
            </button>
            <button
              type="button"
              onClick={() => navigate('/intern-management/intern/reports')}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <BookOpen className="h-4 w-4" /> Write Daily Work Log
            </button>
          </div>
        }
      />

      {internship && (
        <div
          onClick={() => navigate('/intern-management/intern/mentor')}
          className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs transition hover:border-indigo-500/40 dark:border-[#27272A] dark:bg-[#121215]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-[#818CF8]">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">Assigned Mentor</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {internship.mentorId?.name || 'Not assigned yet'}{' '}
                {internship.mentorId?.designation ? `· ${internship.mentorId.designation}` : ''}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-indigo-600 dark:text-[#818CF8]">View Mentor →</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <DashboardCard title="Total Tasks" value={k.totalAssignedTasks ?? 0} icon={ClipboardList} accentColor="indigo" onClick={() => navigate('/intern-management/intern/tasks')} />
        <DashboardCard title="Pending" value={k.pendingTasks ?? 0} icon={Clock} accentColor="amber" onClick={() => navigate('/intern-management/intern/tasks')} />
        <DashboardCard title="In Progress" value={k.inProgressTasks ?? 0} icon={Send} accentColor="sky" onClick={() => navigate('/intern-management/intern/tasks')} />
        <DashboardCard title="Submitted" value={k.submittedTasks ?? 0} icon={BookOpen} accentColor="violet" onClick={() => navigate('/intern-management/intern/submissions')} />
        <DashboardCard title="Completed" value={k.completedTasks ?? 0} icon={CheckCircle2} accentColor="emerald" onClick={() => navigate('/intern-management/intern/tasks')} />
        <DashboardCard title="Overdue" value={k.overdueTasks ?? 0} icon={AlertTriangle} accentColor="rose" onClick={() => navigate('/intern-management/intern/tasks')} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">Upcoming Deadlines</h2>
            <button type="button" onClick={() => navigate('/intern-management/intern/tasks')} className="text-xs font-medium text-indigo-600 hover:underline dark:text-[#818CF8]">
              View all tasks
            </button>
          </div>
          {upcomingDeadlines.length === 0 ? (
            <EmptyState title="No pending deadlines" description="All assigned tasks are completed!" />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#27272A]">
              {upcomingDeadlines.map((t) => (
                <div
                  key={t._id}
                  onClick={() => navigate(`/intern-management/intern/tasks/${t._id}`)}
                  className="flex cursor-pointer items-center justify-between py-3 transition hover:bg-slate-50/70 dark:hover:bg-[#18181B]/60"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                      <span className="font-mono text-xs text-indigo-600 dark:text-[#818CF8]">{t.taskCode}</span> · {t.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                      Due {new Date(t.dueDate).toLocaleDateString()} · {t.progressPercent || 0}% complete
                    </p>
                  </div>
                  <StatusBadge status={t.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">Recent Mentor Feedback</h2>
            <button type="button" onClick={() => navigate('/intern-management/intern/feedback')} className="text-xs font-medium text-indigo-600 hover:underline dark:text-[#818CF8]">
              All feedback
            </button>
          </div>
          {recentFeedback.length === 0 ? (
            <EmptyState icon={MessageSquare} title="No feedback yet" description="Mentor reviews and comments will appear here." />
          ) : (
            <div className="space-y-3">
              {recentFeedback.map((fb) => (
                <div key={fb.id} className="rounded-lg border border-slate-200 p-3 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9]">{fb.title}</span>
                    <StatusBadge status={fb.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">{fb.comment}</p>
                  <p className="mt-1 text-[11px] text-slate-400">By {fb.by}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
