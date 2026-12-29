import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, AlertTriangle, Eye, Pencil } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DataTable } from '../../components/common/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Select } from '../../components/common/Select';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { AssignTaskModal } from './AssignTaskModal';
import { EditTaskModal } from './EditTaskModal';

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const InternTasksPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const portalRole = pathname.startsWith('/intern-management/mentor')
    ? 'mentor'
    : pathname.startsWith('/intern-management/guide')
    ? 'guide'
    : pathname.startsWith('/intern-management/intern')
    ? 'intern'
    : user?.role;
  const canAssign = ['admin', 'mentor'].includes(portalRole);
  const canEdit = ['mentor', 'guide', 'admin'].includes(portalRole);
  const taskBase =
    portalRole === 'intern'
      ? '/intern-management/intern/tasks'
      : portalRole === 'mentor'
      ? '/intern-management/mentor/tasks'
      : '/intern-management/guide/tasks';

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [assignOpen, setAssignOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['intern-tasks', { search, status, priority }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      if (priority) params.set('priority', priority);
      return (await api.get(`/intern-portal/tasks?${params.toString()}`)).data.data;
    },
    refetchInterval: 15000,
  });

  const { data: mentorData } = useQuery({
    queryKey: ['mentor-dashboard'],
    queryFn: async () => (await api.get('/intern-portal/mentor/dashboard')).data.data,
    enabled: canAssign && assignOpen,
  });

  const columns = [
    {
      key: 'title',
      label: 'Task',
      render: (row) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-indigo-600 dark:text-[#818CF8]">{row.taskCode}</span>
            <span className="font-medium text-slate-900 dark:text-[#F1F5F9]">{row.title}</span>
            {row.isOverdue && (
              <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-3 w-3" /> Overdue
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
            {row.category} · {row.departmentId?.name || '—'}
          </p>
        </div>
      ),
    },
    ...(portalRole !== 'intern'
      ? [
          {
            key: 'intern',
            label: 'Assigned Intern',
            render: (row) => (
              <span className="text-sm text-slate-800 dark:text-zinc-200">
                {row.internshipId?.candidateId?.fullName || row.internId?.name || '—'}
              </span>
            ),
          },
        ]
      : []),
    {
      key: 'priority',
      label: 'Priority',
      render: (row) => <StatusBadge status={row.priority} />,
    },
    {
      key: 'progress',
      label: 'Progress',
      render: (row) => (
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
            <div className="h-full rounded-full bg-indigo-500" style={{ width: `${row.progressPercent || 0}%` }} />
          </div>
          <span className="text-xs font-medium tabular-nums text-slate-600 dark:text-zinc-400">
            {row.progressPercent || 0}%
          </span>
        </div>
      ),
    },
    {
      key: 'dueDate',
      label: 'Due Date',
      render: (row) => <span className="text-xs tabular-nums text-slate-600 dark:text-zinc-400">{formatDate(row.dueDate)}</span>,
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
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {canEdit && (
            <button
              type="button"
              onClick={() => setEditingTask(row)}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-medium text-indigo-600 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
            >
              <Pencil className="h-3.5 w-3.5" /> Edit
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(`${taskBase}/${row._id}`)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Eye className="h-3.5 w-3.5" /> View
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={portalRole === 'intern' ? 'My Tasks' : 'Task Management'}
        subtitle={
          portalRole === 'intern'
            ? 'Track assigned tasks, update daily progress (0–100%), and submit deliverables'
            : 'Monitor and manage intern tasks, deadlines, and review statuses'
        }
        actions={
          canAssign && (
            <button
              type="button"
              onClick={() => setAssignOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Assign Task
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by task title or code..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9]"
          />
        </div>
        <Select
          value={status}
          onChange={setStatus}
          options={[
            { value: '', label: 'All Statuses' },
            { value: 'Assigned', label: 'Assigned' },
            { value: 'In Progress', label: 'In Progress' },
            { value: 'Submitted for Review', label: 'Submitted for Review' },
            { value: 'Revision Requested', label: 'Revision Requested' },
            { value: 'Resubmitted', label: 'Resubmitted' },
            { value: 'Approved', label: 'Approved' },
            { value: 'Completed', label: 'Completed' },
          ]}
        />
        <Select
          value={priority}
          onChange={setPriority}
          options={[
            { value: '', label: 'All Priorities' },
            { value: 'Low', label: 'Low' },
            { value: 'Medium', label: 'Medium' },
            { value: 'High', label: 'High' },
            { value: 'Critical', label: 'Critical' },
          ]}
        />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <DataTable
          columns={columns}
          data={tasks}
          onRowClick={(row) => navigate(`${taskBase}/${row._id}`)}
          emptyMessage="No tasks match your filters."
        />
      )}

      {canAssign && (
        <AssignTaskModal
          open={assignOpen}
          onClose={() => setAssignOpen(false)}
          internships={mentorData?.internships || []}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['intern-tasks'] });
            queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
          }}
        />
      )}

      {canEdit && (
        <EditTaskModal
          open={Boolean(editingTask)}
          onClose={() => setEditingTask(null)}
          task={editingTask}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['intern-tasks'] });
            queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
          }}
        />
      )}
    </div>
  );
};
