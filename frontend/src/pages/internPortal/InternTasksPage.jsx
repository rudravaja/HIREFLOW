import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Eye } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DataTable } from '../../components/common/DataTable';
import { SearchBar } from '../../components/common/SearchBar';
import { FilterDropdown } from '../../components/common/FilterDropdown';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AssignTaskModal } from './AssignTaskModal';

const STATUSES = [
  'Assigned',
  'Accepted',
  'In Progress',
  'Submitted for Review',
  'Revision Requested',
  'Resubmitted',
  'Approved',
  'Completed',
];
const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

export const InternTasksPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const canAssign = user?.role === 'admin' || user?.role === 'mentor';

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['intern-tasks', { search, status, priority, overdueOnly }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      if (priority) params.set('priority', priority);
      if (overdueOnly) params.set('overdue', 'true');
      return (await api.get(`/intern-portal/tasks?${params.toString()}`)).data.data;
    },
  });

  const { data: internships = [] } = useQuery({
    queryKey: ['mentor-assignable-internships'],
    queryFn: async () => {
      if (user?.role === 'mentor') {
        return (await api.get('/intern-portal/mentor/dashboard')).data.data.internships;
      }
      return (await api.get('/internships?limit=100')).data.data;
    },
    enabled: canAssign && assignOpen,
  });

  const columns = [
    {
      key: 'taskCode',
      label: 'Task ID',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-[#818CF8]">
          {row.taskCode}
        </span>
      ),
    },
    {
      key: 'title',
      label: 'Task Title',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-[#F1F5F9]">{row.title}</p>
          <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
            {row.category} · {row.departmentId?.name}
          </p>
        </div>
      ),
    },
    ...(user?.role !== 'intern'
      ? [
          {
            key: 'internId',
            label: 'Intern',
            render: (row) => row.internId?.name || '—',
          },
        ]
      : []),
    {
      key: 'priority',
      label: 'Priority',
      render: (row) => <StatusBadge status={row.priority} />,
    },
    {
      key: 'dueDate',
      label: 'Due Date',
      render: (row) => (
        <div className="flex items-center gap-1.5 tabular-nums">
          <span>{new Date(row.dueDate).toLocaleDateString()}</span>
          {row.isOverdue && <StatusBadge status="Overdue" />}
        </div>
      ),
    },
    {
      key: 'progressPercent',
      label: 'Progress',
      render: (row) => (
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-[#27272A]">
            <div
              className="h-full rounded-full bg-indigo-600 dark:bg-[#818CF8]"
              style={{ width: `${row.progressPercent || 0}%` }}
            />
          </div>
          <span className="text-xs tabular-nums">{row.progressPercent || 0}%</span>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/intern-tasks/${row._id}`);
          }}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-[#818CF8] dark:hover:bg-[#818CF8]/15"
        >
          <Eye className="h-3.5 w-3.5" /> Open
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={user?.role === 'intern' ? 'My Tasks' : 'Intern Task Management'}
        subtitle="Track task deadlines, daily progress updates, submissions, and mentor reviews"
        actions={
          canAssign && (
            <button
              type="button"
              onClick={() => setAssignOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Assign New Task
            </button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search tasks by title or ID..."
          className="w-full sm:w-64"
        />
        <FilterDropdown
          value={status}
          onChange={setStatus}
          allLabel="All Statuses"
          options={STATUSES.map((s) => ({ value: s, label: s }))}
        />
        <FilterDropdown
          value={priority}
          onChange={setPriority}
          allLabel="All Priorities"
          options={PRIORITIES.map((p) => ({ value: p, label: p }))}
        />
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]">
          <input
            type="checkbox"
            checked={overdueOnly}
            onChange={(e) => setOverdueOnly(e.target.checked)}
          />
          <span>Overdue Only</span>
        </label>
      </div>

      <DataTable
        columns={columns}
        data={tasks}
        loading={isLoading}
        onRowClick={(row) => navigate(`/intern-tasks/${row._id}`)}
        emptyTitle="No tasks found"
        emptyDescription="Assigned tasks will appear here."
      />

      {canAssign && (
        <AssignTaskModal
          open={assignOpen}
          onClose={() => setAssignOpen(false)}
          internships={internships}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['intern-tasks'] });
            queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
          }}
        />
      )}
    </div>
  );
};
