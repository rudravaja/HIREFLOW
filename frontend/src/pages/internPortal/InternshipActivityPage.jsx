import { useQuery } from '@tanstack/react-query';
import { Bell, History } from 'lucide-react';
import { api } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';

export const InternshipActivityPage = () => {
  const { data: logsRes, isLoading: logsLoading } = useQuery({
    queryKey: ['internship-activity-logs'],
    queryFn: async () => (await api.get('/activity-logs?limit=50')).data.data,
    refetchInterval: 15000,
  });

  const { data: notifRes, isLoading: notifLoading } = useQuery({
    queryKey: ['internship-notifications'],
    queryFn: async () => (await api.get('/notifications?limit=25')).data.data,
    refetchInterval: 15000,
  });

  if (logsLoading || notifLoading) return <LoadingSkeleton rows={6} />;

  const logs = (logsRes || []).filter((l) =>
    ['Internship', 'InternTask', 'DailyWorkLog', 'TaskSubmission'].includes(l.entityType)
  );
  const notifications = notifRes?.notifications || notifRes || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications & Internship Activity"
        subtitle="Audit trail of mentor assignments, task updates, submissions, and review events"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <DashboardCard title="Recent Internship Notifications">
          {!notifications.length ? (
            <EmptyState icon={Bell} title="No notifications yet" description="Mentor and intern alerts will appear here." />
          ) : (
            <div className="space-y-2.5">
              {notifications.slice(0, 15).map((n) => (
                <div key={n._id} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-zinc-800">
                  <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    <span>{n.title}</span>
                    <span className="text-[11px] font-normal text-slate-400">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-zinc-400">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>

        <DashboardCard title="Internship & Task Audit Trail">
          {!logs.length ? (
            <EmptyState icon={History} title="No activity logs yet" description="Internship actions are recorded here automatically." />
          ) : (
            <div className="space-y-2.5">
              {logs.map((l) => (
                <div key={l._id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs dark:border-zinc-800">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-[#F1F5F9]">{l.action}</p>
                    <p className="text-slate-500 dark:text-zinc-400">
                      By {l.actorName || 'System'} · {l.entityType}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400">{new Date(l.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      </div>
    </div>
  );
};
