import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Users,
  GraduationCap,
  ClipboardList,
  CheckCircle2,
  Clock,
  AlertTriangle,
  BookOpen,
  FileCheck2,
  TrendingUp,
  Download,
  Printer,
  Search,
  Eye,
  Award,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api, getErrorMessage } from '../../services/api';
import { useChartTheme } from '../../utils/chartTheme';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { DataTable } from '../../components/common/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Select } from '../../components/common/Select';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const AdminInternshipWorkspacePage = () => {
  const navigate = useNavigate();
  const chartTheme = useChartTheme();
  const [activeTab, setActiveTab] = useState('interns');
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [mentorFilter, setMentorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [exporting, setExporting] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-internship-workspace'],
    queryFn: async () => (await api.get('/intern-portal/admin/workspace')).data.data,
  });

  const k = data?.kpis || {};
  const interns = data?.interns || [];
  const mentors = data?.mentors || [];
  const dailyTrend = data?.dailyTrend || [];
  const departmentPerformance = data?.departmentPerformance || [];

  const departmentOptions = useMemo(() => {
    const map = new Map();
    interns.forEach((i) => {
      if (i.departmentId?._id) map.set(i.departmentId._id, i.departmentId.name);
    });
    return [
      { value: '', label: 'All Departments' },
      ...Array.from(map.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [interns]);

  const mentorOptions = useMemo(() => {
    return [
      { value: '', label: 'All Mentors' },
      ...mentors.map((m) => ({ value: m._id, label: m.name })),
    ];
  }, [mentors]);

  const statusOptions = [
    { value: '', label: 'All Statuses' },
    { value: 'Active', label: 'Active' },
    { value: 'Completed', label: 'Completed' },
    { value: 'Extended', label: 'Extended' },
    { value: 'Terminated', label: 'Terminated' },
    { value: 'Converted to Full-Time', label: 'Converted to Full-Time' },
  ];

  const filteredInterns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return interns.filter((row) => {
      if (departmentFilter && String(row.departmentId?._id || '') !== departmentFilter) return false;
      if (mentorFilter && String(row.mentorId?._id || '') !== mentorFilter) return false;
      if (statusFilter && row.status !== statusFilter) return false;
      if (q) {
        const hay = [
          row.candidateId?.fullName,
          row.candidateId?.email,
          row.internshipCode,
          row.positionId?.title,
          row.departmentId?.name,
          row.mentorId?.name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [interns, search, departmentFilter, mentorFilter, statusFilter]);

  const handleExportCsv = async (reportType) => {
    try {
      setExporting(reportType);
      const res = await api.get('/intern-portal/export/csv', {
        params: { reportType },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `hireflow-${reportType}-report.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Exported ${reportType} CSV report`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting('');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Internship Hub" subtitle="Loading company-wide internship workspace..." />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  const internColumns = [
    {
      key: 'intern',
      label: 'Intern',
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            {(row.candidateId?.fullName || 'I').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900 dark:text-zinc-100">
              {row.candidateId?.fullName || '—'}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-zinc-400">
              {row.internshipCode} · {row.candidateId?.email || ''}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'department',
      label: 'Department & Role',
      render: (row) => (
        <div>
          <p className="text-sm font-medium text-slate-800 dark:text-zinc-200">{row.departmentId?.name || '—'}</p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">{row.positionId?.title || 'Intern'}</p>
        </div>
      ),
    },
    {
      key: 'mentor',
      label: 'Assigned Mentor',
      render: (row) => (
        <div>
          <p className="text-sm text-slate-800 dark:text-zinc-200">{row.mentorId?.name || 'Unassigned'}</p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">{row.mentorId?.designation || ''}</p>
        </div>
      ),
    },
    {
      key: 'duration',
      label: 'Duration',
      render: (row) => (
        <div className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
          <p>{formatDate(row.startDate)}</p>
          <p>to {formatDate(row.endDate)}</p>
        </div>
      ),
    },
    {
      key: 'tasks',
      label: 'Tasks (Done / Total)',
      render: (row) => (
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400">{row.metrics?.completedTasks ?? 0}</span>
            <span className="text-slate-400">/</span>
            <span className="text-slate-700 dark:text-zinc-200">{row.metrics?.totalTasks ?? 0}</span>
            {(row.metrics?.overdueTasks ?? 0) > 0 && (
              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                {row.metrics.overdueTasks} overdue
              </span>
            )}
          </div>
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-indigo-500 transition-all"
              style={{ width: `${row.metrics?.completionRate ?? 0}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: 'activity',
      label: 'Logs & Attendance',
      render: (row) => (
        <div className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
          <p>{row.metrics?.dailyLogsCount ?? 0} blogs</p>
          <p>{row.metrics?.presentDays ?? 0} present days</p>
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
      label: 'Profile',
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/internship-workspace/${row._id}`);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <Eye className="h-3.5 w-3.5" /> 360° View
        </button>
      ),
    },
  ];

  const mentorColumns = [
    {
      key: 'name',
      label: 'Mentor',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-zinc-100">{row.name}</p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'designation',
      label: 'Role / Designation',
      render: (row) => (
        <div className="flex items-center gap-2">
          <StatusBadge status={row.role} />
          <span className="text-xs text-slate-600 dark:text-zinc-400">{row.designation || '—'}</span>
        </div>
      ),
    },
    {
      key: 'interns',
      label: 'Assigned Interns',
      render: (row) => (
        <span className="text-sm font-semibold text-slate-800 dark:text-zinc-100 tabular-nums">
          {row.activeInternsCount} active / {row.assignedInternsCount} total
        </span>
      ),
    },
    {
      key: 'tasks',
      label: 'Tasks Assigned / Completed',
      render: (row) => (
        <span className="text-sm text-slate-700 dark:text-zinc-300 tabular-nums">
          {row.completedTasksCount} / {row.totalTasksAssigned}
        </span>
      ),
    },
  ];

  const kpiCards = [
    { label: 'Active Interns', value: k.totalActiveInterns ?? 0, icon: GraduationCap, color: 'text-indigo-500 bg-indigo-500/10' },
    { label: 'Completed Internships', value: k.completedInternships ?? 0, icon: Award, color: 'text-emerald-500 bg-emerald-500/10' },
    { label: 'Total Assigned Tasks', value: k.totalAssignedTasks ?? 0, icon: ClipboardList, color: 'text-sky-500 bg-sky-500/10' },
    { label: 'Tasks Completed', value: k.tasksCompleted ?? 0, icon: CheckCircle2, color: 'text-emerald-500 bg-emerald-500/10' },
    { label: 'Pending Tasks', value: k.pendingTasks ?? 0, icon: Clock, color: 'text-amber-500 bg-amber-500/10' },
    { label: 'Overdue Tasks', value: k.overdueTasks ?? 0, icon: AlertTriangle, color: 'text-rose-500 bg-rose-500/10' },
    { label: 'Daily Blogs Submitted', value: k.dailyReportsSubmitted ?? 0, icon: BookOpen, color: 'text-violet-500 bg-violet-500/10' },
    { label: 'Logs Awaiting Review', value: k.reportsAwaitingReview ?? 0, icon: FileCheck2, color: 'text-amber-500 bg-amber-500/10' },
    { label: 'Avg Completion Rate', value: `${k.avgTaskCompletionRate ?? 0}%`, icon: TrendingUp, color: 'text-indigo-500 bg-indigo-500/10' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Internship Management Hub"
        subtitle="Centralized oversight of interns, mentors, daily tasks, work blogs, attendance, and performance analytics"
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              disabled={exporting === 'interns'}
              onClick={() => handleExportCsv('interns')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting === 'interns' ? 'Exporting...' : 'Export Interns CSV'}
            </button>
            <button
              type="button"
              disabled={exporting === 'tasks'}
              onClick={() => handleExportCsv('tasks')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting === 'tasks' ? 'Exporting...' : 'Export Tasks CSV'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Printer className="h-3.5 w-3.5" /> Print / PDF Report
            </button>
          </div>
        }
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#27272A] dark:bg-[#121215]"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">{card.label}</span>
                <div className={`rounded-lg p-2 ${card.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <DashboardCard title="7-Day Activity & Reporting Consistency" subtitle="Daily blogs submitted, tasks completed, and intern attendance">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyTrend} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridStroke} />
                <XAxis dataKey="day" tick={chartTheme.tickStyle} />
                <YAxis tick={chartTheme.tickStyle} allowDecimals={false} />
                <Tooltip contentStyle={chartTheme.tooltipContentStyle} />
                <Legend wrapperStyle={chartTheme.legendStyle} />
                <Area type="monotone" dataKey="reportsSubmitted" name="Daily Blogs" stroke="#818CF8" fill="#818CF8" fillOpacity={0.2} />
                <Area type="monotone" dataKey="tasksCompleted" name="Tasks Completed" stroke="#34D399" fill="#34D399" fillOpacity={0.2} />
                <Area type="monotone" dataKey="presentInterns" name="Present Interns" stroke="#60A5FA" fill="#60A5FA" fillOpacity={0.15} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </DashboardCard>

        <DashboardCard title="Department-Wise Intern Performance" subtitle="Total vs completed tasks across departments">
          <div className="h-64 w-full">
            {departmentPerformance.length === 0 ? (
              <EmptyState icon={Users} title="No department data yet" description="Assign interns to departments to see performance." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={departmentPerformance} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridStroke} />
                  <XAxis dataKey="department" tick={chartTheme.tickStyle} />
                  <YAxis tick={chartTheme.tickStyle} allowDecimals={false} />
                  <Tooltip contentStyle={chartTheme.tooltipContentStyle} />
                  <Legend wrapperStyle={chartTheme.legendStyle} />
                  <Bar dataKey="totalTasks" name="Total Tasks" fill="#818CF8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="completedTasks" name="Completed" fill="#34D399" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </DashboardCard>
      </div>

      {/* Tabs: All Interns vs All Mentors */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-[#27272A]">
        <button
          type="button"
          onClick={() => setActiveTab('interns')}
          className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === 'interns'
              ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          All Interns ({interns.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('mentors')}
          className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === 'mentors'
              ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          Mentors & Supervisors ({mentors.length})
        </button>
      </div>

      {activeTab === 'interns' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search intern, code, email..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-[#27272A] dark:bg-[#121215] dark:text-zinc-100"
              />
            </div>
            <Select value={departmentFilter} onChange={setDepartmentFilter} options={departmentOptions} placeholder="All Departments" />
            <Select value={mentorFilter} onChange={setMentorFilter} options={mentorOptions} placeholder="All Mentors" />
            <Select value={statusFilter} onChange={setStatusFilter} options={statusOptions} placeholder="All Statuses" />
          </div>

          <DataTable
            columns={internColumns}
            data={filteredInterns}
            onRowClick={(row) => navigate(`/internship-workspace/${row._id}`)}
            emptyMessage="No interns match your current filters."
          />
        </div>
      ) : (
        <DataTable
          columns={mentorColumns}
          data={mentors}
          emptyMessage="No active mentors or supervisors found."
        />
      )}
    </div>
  );
};
