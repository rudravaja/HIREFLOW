import { useQuery } from '@tanstack/react-query';
import { Mail, Building2, UserCheck, Calendar } from 'lucide-react';
import { api } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { UserAvatar } from '../../components/common/UserAvatar';
import { StatusBadge } from '../../components/common/StatusBadge';

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const MyMentorPage = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['intern-dashboard'],
    queryFn: async () => (await api.get('/intern-portal/intern/dashboard')).data.data,
    refetchInterval: 15000,
  });

  if (isLoading) return <LoadingSkeleton rows={4} />;

  const internship = data?.internship;
  const mentor = internship?.mentorId;

  return (
    <div className="space-y-6">
      <PageHeader title="My Mentor" subtitle="Your assigned senior mentor and internship details" />

      {!mentor ? (
        <EmptyState
          icon={UserCheck}
          title="No mentor assigned yet"
          description="HR Admin will assign a mentor to your internship soon."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
            <div className="flex items-center gap-4">
              <UserAvatar name={mentor.name} avatarUrl={mentor.avatarUrl} size="lg" />
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">{mentor.name}</h2>
                <p className="text-sm text-indigo-600 dark:text-[#818CF8]">{mentor.designation || 'Senior Mentor'}</p>
              </div>
            </div>

            <div className="mt-6 space-y-3 border-t border-slate-100 pt-4 text-sm dark:border-zinc-800">
              <div className="flex items-center gap-2.5 text-slate-700 dark:text-zinc-300">
                <Mail className="h-4 w-4 text-slate-400" />
                <a href={`mailto:${mentor.email}`} className="hover:underline">{mentor.email}</a>
              </div>
              <div className="flex items-center gap-2.5 text-slate-700 dark:text-zinc-300">
                <Building2 className="h-4 w-4 text-slate-400" />
                <span>{mentor.departmentId?.name || internship?.departmentId?.name || '—'}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">My Internship Summary</h3>
              <StatusBadge status={internship.status} />
            </div>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Internship Code</dt>
                <dd className="font-mono font-medium text-slate-800 dark:text-zinc-200">{internship.internshipCode}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Position</dt>
                <dd className="font-medium text-slate-800 dark:text-zinc-200">{internship.positionId?.title || 'Intern'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Department</dt>
                <dd className="font-medium text-slate-800 dark:text-zinc-200">{internship.departmentId?.name || '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Duration</dt>
                <dd className="font-medium text-slate-800 dark:text-zinc-200">{internship.duration || '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="flex items-center gap-1 text-slate-500"><Calendar className="h-3.5 w-3.5" /> Period</dt>
                <dd className="font-medium text-slate-800 dark:text-zinc-200 tabular-nums">
                  {formatDate(internship.startDate)} – {formatDate(internship.endDate)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
