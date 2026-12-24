import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ClipboardList,
  Clock,
  CheckCircle2,
  AlertTriangle,
  CalendarCheck2,
  BookOpen,
  MessageSquare,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';

const getTodayYMD = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const InternDashboardPage = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['intern-dashboard'],
    queryFn: async () => (await api.get('/intern-portal/intern/dashboard')).data.data,
  });

  const markAttendanceMutation = useMutation({
    mutationFn: (status) =>
      api.post('/intern-portal/attendance', {
        date: getTodayYMD(),
        status,
      }),
    onSuccess: (_, status) => {
      toast.success(`Today's attendance marked as ${status}`);
      queryClient.invalidateQueries({ queryKey: ['intern-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['intern-attendance'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Intern Workspace" subtitle="Loading your tasks and daily schedule..." />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  const k = data?.kpis || {};
  const internship = data?.internship;
  const upcomingDeadlines = data?.upcomingDeadlines || [];
  const latestFeedback = data?.latestFeedback || [];
  const todayAttendance = data?.todayAttendance;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Intern Workspace"
        subtitle={
          internship
            ? `${internship.positionId?.title || 'Intern'} · ${internship.departmentId?.name || ''} · Mentor: ${internship.mentorId?.name || 'Unassigned'}`
            : 'Your personal internship tasks, daily journal, and attendance'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/intern-tasks')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ClipboardList className="h-4 w-4" /> Update Task Progress
            </button>
            <button
              type="button"
              onClick={() => navigate('/daily-logs')}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <BookOpen className="h-4 w-4" /> Write Daily Work Blog
            </button>
          </div>
        }
      />

      {/* Quick Daily Attendance Bar */}
      {internship && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-[#27272A] dark:bg-[#121215] sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-[#34D399]/15 dark:text-[#34D399]">
              <CalendarCheck2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Today&apos;s Attendance ({getTodayYMD()})
              </p>
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                {todayAttendance
                  ? `Marked as ${todayAttendance.status}`
                  : 'Mark your daily attendance separately from your work blog.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {todayAttendance ? (
              <StatusBadge status={todayAttendance.status} />
            ) : (
              ['Present', 'Half Day', 'Leave'].map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={markAttendanceMutation.isPending}
                  onClick={() => markAttendanceMutation.mutate(st)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:hover:border-[#818CF8]"
                >
                  Mark {st}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DashboardCard title="Total Assigned Tasks" value={k.totalAssignedTasks ?? 0} icon={ClipboardList} accentColor="indigo" onClick={() => navigate('/intern-tasks')} />
        <DashboardCard title="Pending / Action Needed" value={k.pendingTasks ?? 0} icon={Clock} accentColor="amber" onClick={() => navigate('/intern-tasks')} />
        <DashboardCard title="In Progress" value={k.inProgressTasks ?? 0} icon={ClipboardList} accentColor="sky" onClick={() => navigate('/intern-tasks')} />
        <DashboardCard title="Completed Tasks" value={k.completedTasks ?? 0} icon={CheckCircle2} accentColor="emerald" onClick={() => navigate('/intern-tasks')} />
        <DashboardCard title="Overdue Tasks" value={k.overdueTasks ?? 0} icon={AlertTriangle} accentColor="rose" onClick={() => navigate('/intern-tasks')} />
        <DashboardCard title="Attendance Rate" value={`${k.attendanceRate ?? 0}%`} icon={CalendarCheck2} accentColor="emerald" onClick={() => navigate('/attendance')} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Upcoming Deadlines */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Upcoming Task Deadlines
            </h2>
            <button
              type="button"
              onClick={() => navigate('/intern-tasks')}
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-[#818CF8]"
            >
              My Tasks
            </button>
          </div>
          {upcomingDeadlines.length === 0 ? (
            <EmptyState title="No pending deadlines" description="All assigned tasks are completed!" />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#27272A]">
              {upcomingDeadlines.map((t) => (
                <div
                  key={t._id}
                  onClick={() => navigate(`/intern-tasks/${t._id}`)}
                  className="flex cursor-pointer items-center justify-between py-3 transition hover:bg-slate-50/70 dark:hover:bg-[#18181B]/60"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                      {t.title}{' '}
                      <span className="font-mono text-xs text-indigo-600 dark:text-[#818CF8]">
                        ({t.taskCode})
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                      Due {new Date(t.dueDate).toLocaleDateString()} · {t.progressPercent}% complete
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {t.isOverdue && <StatusBadge status="Overdue" />}
                    <StatusBadge status={t.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Latest Mentor Feedback */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Latest Mentor Feedback
          </h2>
          {latestFeedback.length === 0 ? (
            <EmptyState icon={MessageSquare} title="No feedback yet" description="Feedback from mentor reviews will appear here." />
          ) : (
            <div className="space-y-3">
              {latestFeedback.map((fb) => (
                <div
                  key={fb._id}
                  onClick={() => fb.taskId?._id && navigate(`/intern-tasks/${fb.taskId._id}`)}
                  className="cursor-pointer rounded-lg border border-slate-200/80 bg-slate-50 p-3 text-xs transition hover:border-indigo-300 dark:border-[#27272A] dark:bg-[#18181B]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                      {fb.taskId?.title} ({fb.taskId?.taskCode})
                    </span>
                    <StatusBadge
                      status={fb.reviewStatus === 'Approved' ? 'Approved' : 'Revision Requested'}
                    />
                  </div>
                  <p className="mt-1.5 text-slate-600 dark:text-[#A1A1AA]">{fb.mentorFeedback}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
