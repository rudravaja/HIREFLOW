import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { DataTable } from '../../components/common/DataTable';
import { FilterDropdown } from '../../components/common/FilterDropdown';

export const ActivityLogsPage = () => {
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);

  const { data: logsRes, isLoading } = useQuery({
    queryKey: ['activity-logs', { entityType, page }],
    queryFn: async () => {
      const params = new URLSearchParams({ page, limit: 25 });
      if (entityType) params.set('entityType', entityType);
      return (await api.get(`/activity-logs?${params.toString()}`)).data;
    },
  });

  const columns = [
    {
      key: 'createdAt',
      label: 'Timestamp',
      render: (row) => (
        <span className="text-xs text-slate-500">
          {new Date(row.createdAt).toLocaleString()}
        </span>
      ),
    },
    { key: 'actorName', label: 'Actor' },
    {
      key: 'action',
      label: 'Action',
      render: (row) => (
        <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-indigo-600 dark:bg-[#1A2435] dark:text-[#818CF8]">
          {row.action}
        </code>
      ),
    },
    { key: 'entityType', label: 'Entity' },
    {
      key: 'newValue',
      label: 'Details',
      render: (row) => {
        const detail = row.newValue || row.oldValue;
        return (
          <span className="block max-w-xs truncate text-xs text-slate-500 dark:text-[#A1AEC0]">
            {detail ? JSON.stringify(detail) : '—'}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity Logs"
        subtitle="Immutable system-wide audit trail of recruitment, internship, and HR actions"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Activity Logs' }]}
      />

      <div className="flex items-center gap-3">
        <FilterDropdown
          value={entityType}
          onChange={(v) => {
            setEntityType(v);
            setPage(1);
          }}
          allLabel="All Entities"
          options={[
            'Candidate',
            'Job',
            'Interview',
            'Feedback',
            'Department',
            'Internship',
            'Employee',
            'Onboarding',
            'User',
            'Setting',
          ].map((e) => ({ value: e, label: e }))}
        />
      </div>

      <DataTable
        columns={columns}
        data={logsRes?.data || []}
        loading={isLoading}
        pagination={logsRes?.meta}
        onPageChange={setPage}
        emptyTitle="No activity logs yet"
      />
    </div>
  );
};
