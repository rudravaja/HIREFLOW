import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Users, Eye } from 'lucide-react';
import { api } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { UserAvatar } from '../../components/common/UserAvatar';

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const MentorInternsPage = () => {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ['mentor-dashboard'],
    queryFn: async () => (await api.get('/intern-portal/mentor/dashboard')).data.data,
    refetchInterval: 15000,
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;

  const internships = data?.internships || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Interns"
        subtitle="Interns assigned to you, their active tasks, and overall progress"
      />

      {internships.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No interns assigned yet"
          description="Once HR Admin assigns an intern to you, they will appear here automatically."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {internships.map((intern) => {
            const name = intern.candidateId?.fullName || intern.internUserId?.name || 'Intern';
            return (
              <div
                key={intern._id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar name={name} avatarUrl={intern.internUserId?.avatarUrl} size="md" />
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-[#F1F5F9]">{name}</p>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                          {intern.positionId?.title || 'Intern'} · {intern.departmentId?.name || '—'}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={intern.status} />
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs dark:bg-[#18181B]">
                    <div>
                      <p className="text-slate-500">Joining Date</p>
                      <p className="font-medium text-slate-800 dark:text-zinc-200">{formatDate(intern.startDate)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Duration</p>
                      <p className="font-medium text-slate-800 dark:text-zinc-200">{intern.duration || '—'}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Active Tasks</p>
                      <p className="font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                        {intern.metrics?.activeTasks ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Completed Tasks</p>
                      <p className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {intern.metrics?.completedTasks ?? 0}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-slate-500">Overall Progress</span>
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                        {intern.metrics?.overallProgress ?? 0}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all"
                        style={{ width: `${intern.metrics?.overallProgress ?? 0}%` }}
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(`/intern-management/mentor/interns/${intern._id}`)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Eye className="h-3.5 w-3.5" /> Open Full Profile
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
