import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBodyScrollLock } from '../../components/common/FormModal';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Users,
  GraduationCap,
  ClipboardList,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Eye,
  Award,
  Download,
  Printer,
  Search,
  UserPlus,
  UserX,
  Briefcase,
  Plus,
  Copy,
  Check,
  Trash2,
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
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const SECTION_META = {
  overview: {
    title: 'Internship Overview',
    subtitle: 'Company-wide internship KPIs, activity trends, and department performance',
  },
  interns: {
    title: 'Intern Directory',
    subtitle: 'Search, filter, and manage all company interns and their 360° profiles',
  },
  mentors: {
    title: 'Mentor Management',
    subtitle: 'View eligible senior mentors, assigned intern counts, and review workloads',
  },
  assignments: {
    title: 'Mentor Assignments',
    subtitle: 'Assign, change, or remove mentor assignments and monitor unassigned interns',
  },
  reports: {
    title: 'Performance Reports',
    subtitle: 'Analytics, department summaries, CSV exports, and printable internship reports',
  },
};

export const AdminInternshipWorkspacePage = ({ defaultSection = 'overview' }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const chartTheme = useChartTheme();

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [mentorFilter, setMentorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [exporting, setExporting] = useState('');

  // Mentor assignment modal state
  const [assignTarget, setAssignTarget] = useState(null);
  const [selectedMentorId, setSelectedMentorId] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);

  // Add Intern modal state
  const [addInternOpen, setAddInternOpen] = useState(false);
  const [createdCreds, setCreatedCreds] = useState(null);
  useBodyScrollLock(Boolean(assignTarget || createdCreds || addInternOpen));
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [internForm, setInternForm] = useState({
    candidateId: '',
    departmentId: '',
    positionId: '',
    mentorId: '',
    startDate: getTodayYMD(),
    endDate: getTodayYMD(),
    duration: '3 Months',
    workMode: 'Onsite',
    status: 'Active',
  });

  const { data: formOpts } = useQuery({
    queryKey: ['portal-form-options'],
    queryFn: async () => (await api.get('/intern-portal/form-options')).data.data,
    enabled: addInternOpen,
  });

  const candidates = formOpts?.candidates || [];
  const departments = formOpts?.departments || [];
  const positions = formOpts?.positions || [];

  const createInternMutation = useMutation({
    mutationFn: (payload) => api.post('/intern-portal/interns', payload),
    onSuccess: (res) => {
      toast.success('Intern added & account linked');
      setAddInternOpen(false);
      if (res.data?.meta?.temporaryCredentials) {
        setCreatedCreds(res.data.meta.temporaryCredentials);
      }
      queryClient.invalidateQueries({ queryKey: ['admin-internship-overview'] });
      queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['admin-internship-overview'],
    queryFn: async () => (await api.get('/intern-portal/admin/overview')).data.data,
    refetchInterval: 15000,
  });

  const assignMutation = useMutation({
    mutationFn: ({ internshipId, mentorId }) =>
      api.patch(`/intern-portal/internships/${internshipId}/assign-mentor`, { mentorId: mentorId || null }),
    onSuccess: (res) => {
      toast.success(res.data?.message || 'Mentor assignment updated');
      setAssignTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin-internship-overview'] });
      queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['intern-dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const removeMutation = useMutation({
    mutationFn: (id) => api.delete(`/intern-portal/interns/${id}`),
    onSuccess: (res) => {
      toast.success(res?.data?.message || 'Intern removed and user account deactivated');
      setRemoveTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin-internship-overview'] });
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const k = data?.kpis || {};
  const interns = data?.interns || [];
  const mentors = data?.mentors || [];
  const dailyTrend = data?.dailyTrend || [];
  const departmentPerformance = data?.departmentPerformance || [];
  const maxInternsPerMentor = data?.maxInternsPerMentor || 0;

  const departmentOptions = useMemo(() => {
    const map = new Map();
    interns.forEach((i) => {
      if (i.departmentId?._id) map.set(i.departmentId._id, i.departmentId.name);
    });
    return [{ value: '', label: 'All Departments' }, ...Array.from(map.entries()).map(([value, label]) => ({ value, label }))];
  }, [interns]);

  const mentorOptions = useMemo(
    () => [
      { value: '', label: 'All Mentors' },
      { value: '__unassigned__', label: 'Unassigned Only' },
      ...mentors.map((m) => ({ value: m._id, label: m.name })),
    ],
    [mentors]
  );

  const filteredInterns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return interns.filter((row) => {
      if (departmentFilter && String(row.departmentId?._id || '') !== departmentFilter) return false;
      if (mentorFilter === '__unassigned__' && row.mentorId) return false;
      if (mentorFilter && mentorFilter !== '__unassigned__' && String(row.mentorId?._id || '') !== mentorFilter) return false;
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
        <PageHeader title={SECTION_META[defaultSection]?.title || 'Internship Hub'} subtitle="Loading internship data..." />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  const meta = SECTION_META[defaultSection] || SECTION_META.overview;

  const kpiCards = [
    { label: 'Total Interns', value: k.totalInterns ?? 0, icon: GraduationCap, accent: 'indigo' },
    { label: 'Active Interns', value: k.activeInterns ?? 0, icon: Users, accent: 'emerald' },
    { label: 'Upcoming Interns', value: k.upcomingInterns ?? 0, icon: Clock, accent: 'sky' },
    { label: 'Completed', value: k.completedInternships ?? 0, icon: CheckCircle2, accent: 'indigo' },
    { label: 'Full-Time Conversions', value: k.fullTimeConversions ?? 0, icon: Award, accent: 'emerald' },
    { label: 'Total Mentors', value: k.totalMentors ?? 0, icon: Briefcase, accent: 'violet' },
    { label: 'Unassigned Interns', value: k.unassignedInterns ?? 0, icon: UserX, accent: 'amber' },
    { label: 'Active Tasks', value: k.activeTasks ?? 0, icon: ClipboardList, accent: 'sky' },
    { label: 'Pending Reviews', value: k.pendingReviews ?? 0, icon: Eye, accent: 'amber' },
    { label: 'Overdue Tasks', value: k.overdueTasks ?? 0, icon: AlertTriangle, accent: 'rose' },
  ];

  const internColumns = [
    {
      key: 'intern',
      label: 'Intern',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-[#F1F5F9]">{row.candidateId?.fullName || '—'}</p>
          <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
            {row.internshipCode} · {row.candidateId?.email || ''}
          </p>
        </div>
      ),
    },
    {
      key: 'department',
      label: 'Department & Role',
      render: (row) => (
        <div>
          <p className="text-sm text-slate-800 dark:text-zinc-200">{row.departmentId?.name || '—'}</p>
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
      key: 'tasks',
      label: 'Tasks (Done / Total)',
      render: (row) => (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400">{row.metrics?.completedTasks ?? 0}</span>
            <span className="text-slate-400">/</span>
            <span>{row.metrics?.totalTasks ?? 0}</span>
            {(row.metrics?.overdueTasks ?? 0) > 0 && (
              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-600 dark:text-rose-400">
                {row.metrics.overdueTasks} overdue
              </span>
            )}
          </div>
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
            <div className="h-full rounded-full bg-indigo-500" style={{ width: `${row.metrics?.completionRate ?? 0}%` }} />
          </div>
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
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => {
              setAssignTarget(row);
              setSelectedMentorId(row.mentorId?._id || '');
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <UserPlus className="h-3.5 w-3.5" /> {row.mentorId ? 'Change Mentor' : 'Assign Mentor'}
          </button>
          <button
            type="button"
            onClick={() => navigate(`/intern-management/guide/interns/${row._id}`)}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Eye className="h-3.5 w-3.5" /> Profile
          </button>
          {row.status !== 'Discontinued' && (
            <button
              type="button"
              onClick={() => setRemoveTarget(row)}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-rose-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-rose-400"
              title="Remove Intern & Deactivate Login"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const mentorColumns = [
    {
      key: 'name',
      label: 'Mentor',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-[#F1F5F9]">{row.name}</p>
          <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Role & Department',
      render: (row) => (
        <div className="flex items-center gap-2">
          <StatusBadge status={row.role} />
          <span className="text-xs text-slate-500">{row.departmentId?.name || row.designation || '—'}</span>
        </div>
      ),
    },
    {
      key: 'interns',
      label: 'Assigned Interns',
      render: (row) => (
        <span className="text-sm font-semibold tabular-nums">
          {row.activeInternsCount} active / {row.assignedInternsCount} total
          {maxInternsPerMentor > 0 ? ` (max ${maxInternsPerMentor})` : ''}
        </span>
      ),
    },
    {
      key: 'tasks',
      label: 'Tasks Completed / Total',
      render: (row) => (
        <span className="text-sm tabular-nums">
          {row.completedTasksCount} / {row.totalTasksAssigned}
        </span>
      ),
    },
    {
      key: 'reviews',
      label: 'Pending Reviews',
      render: (row) => <span className="text-sm font-medium text-amber-600 dark:text-amber-400 tabular-nums">{row.pendingReviewsCount}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={meta.title}
        subtitle={meta.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => setAddInternOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add Intern
            </button>
            <button
              type="button"
              disabled={exporting === 'interns'}
              onClick={() => handleExportCsv('interns')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" /> Interns CSV
            </button>
            <button
              type="button"
              disabled={exporting === 'tasks'}
              onClick={() => handleExportCsv('tasks')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" /> Tasks CSV
            </button>
            <button
              type="button"
              disabled={exporting === 'daily_logs'}
              onClick={() => handleExportCsv('daily_logs')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" /> Daily Logs CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </button>
          </div>
        }
      />

      {(defaultSection === 'overview' || defaultSection === 'reports') && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {kpiCards.map((c) => (
              <DashboardCard key={c.label} title={c.label} value={c.value} icon={c.icon} accentColor={c.accent} />
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <DashboardCard title="7-Day Activity & Reporting Consistency" subtitle="Daily work logs submitted & tasks completed">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyTrend} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridStroke} />
                    <XAxis dataKey="day" tick={chartTheme.tickStyle} />
                    <YAxis tick={chartTheme.tickStyle} allowDecimals={false} />
                    <Tooltip contentStyle={chartTheme.tooltipContentStyle} />
                    <Legend wrapperStyle={chartTheme.legendStyle} />
                    <Area type="monotone" dataKey="reportsSubmitted" name="Daily Logs" stroke="#818CF8" fill="#818CF8" fillOpacity={0.2} />
                    <Area type="monotone" dataKey="tasksCompleted" name="Tasks Completed" stroke="#34D399" fill="#34D399" fillOpacity={0.2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </DashboardCard>

            <DashboardCard title="Department-Wise Intern Performance" subtitle="Assigned vs completed tasks by department">
              <div className="h-64 w-full">
                {departmentPerformance.length === 0 ? (
                  <EmptyState icon={Users} title="No department data yet" description="Create internships to view department metrics." />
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
        </>
      )}

      {(defaultSection === 'mentors' || defaultSection === 'overview' || defaultSection === 'reports') && (
        <DashboardCard title={`Mentors & Senior Employees (${mentors.length})`}>
          <DataTable columns={mentorColumns} data={mentors} emptyMessage="No eligible mentor accounts found." />
        </DashboardCard>
      )}

      {(defaultSection === 'interns' || defaultSection === 'assignments' || defaultSection === 'overview') && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search intern, code, email..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9]"
              />
            </div>
            <Select value={departmentFilter} onChange={setDepartmentFilter} options={departmentOptions} placeholder="All Departments" />
            <Select value={mentorFilter} onChange={setMentorFilter} options={mentorOptions} placeholder="All Mentors" />
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'Upcoming', label: 'Upcoming' },
                { value: 'Active', label: 'Active' },
                { value: 'On Leave', label: 'On Leave' },
                { value: 'Completed', label: 'Completed' },
                { value: 'Converted to Full-Time', label: 'Converted to Full-Time' },
                { value: 'Discontinued', label: 'Discontinued' },
              ]}
            />
          </div>

          <DataTable
            columns={internColumns}
            data={filteredInterns}
            onRowClick={(row) => navigate(`/intern-management/guide/interns/${row._id}`)}
            emptyMessage="No interns match your filters."
          />
        </div>
      )}

      {/* Mentor Assignment Modal */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050810]/65 p-4 backdrop-blur-sm overscroll-contain">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-[#27272A] dark:bg-[#121215]">
            <h3 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Assign Mentor — {assignTarget.candidateId?.fullName}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#A1A1AA]">
              {assignTarget.internshipCode} · {assignTarget.departmentId?.name}
            </p>
            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-zinc-300">Select Mentor</label>
              <Select
                value={selectedMentorId}
                onChange={setSelectedMentorId}
                options={[
                  { value: '', label: 'Unassigned (Remove Mentor)' },
                  ...mentors.map((m) => ({
                    value: m._id,
                    label: `${m.name} (${m.activeInternsCount} active)`,
                  })),
                ]}
              />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 dark:border-zinc-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={assignMutation.isPending}
                onClick={() =>
                  assignMutation.mutate({ internshipId: assignTarget._id, mentorId: selectedMentorId })
                }
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {assignMutation.isPending ? 'Saving...' : 'Save Assignment'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* One-time Intern Login Credentials Modal */}
      {createdCreds && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050810]/65 p-4 backdrop-blur-sm overscroll-contain">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-[#27272A] dark:bg-[#121215]">
            <h3 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">Intern Account Created</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#A1A1AA]">
              Copy these one-time login credentials and share them securely with the intern.
            </p>
            <div className="mt-4 space-y-2 rounded-lg bg-slate-50 p-3 text-xs font-mono dark:bg-[#18181B]">
              <p>Email: {createdCreds.email}</p>
              <p>Password: {createdCreds.password}</p>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`Email: ${createdCreds.email}\nPassword: ${createdCreds.password}`);
                  setCopiedCreds(true);
                  setTimeout(() => setCopiedCreds(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium dark:border-zinc-700"
              >
                {copiedCreds ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCreds ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => setCreatedCreds(null)}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Intern Modal */}
      {addInternOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050810]/65 p-4 backdrop-blur-sm overscroll-contain">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-[#27272A] dark:bg-[#121215]">
            <h3 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">Add / Convert Candidate to Intern</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#A1A1AA]">
              Links the candidate record, creates an intern login account, and notifies the assigned mentor.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!internForm.candidateId || !internForm.departmentId || !internForm.positionId) {
                  toast.error('Candidate, department, and position are required');
                  return;
                }
                createInternMutation.mutate({
                  ...internForm,
                  mentorId: internForm.mentorId || null,
                  createInternAccount: true,
                });
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Candidate <span className="text-rose-500">*</span></label>
                <Select
                  value={internForm.candidateId}
                  onChange={(val) => setInternForm({ ...internForm, candidateId: val })}
                  placeholder="Select candidate..."
                  options={candidates.map((c) => ({ value: c._id, label: `${c.fullName} (${c.email})` }))}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Department <span className="text-rose-500">*</span></label>
                  <Select
                    value={internForm.departmentId}
                    onChange={(val) => setInternForm({ ...internForm, departmentId: val })}
                    placeholder="Select department..."
                    options={departments.map((d) => ({ value: d._id, label: d.name }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Position <span className="text-rose-500">*</span></label>
                  <Select
                    value={internForm.positionId}
                    onChange={(val) => setInternForm({ ...internForm, positionId: val })}
                    placeholder="Select position..."
                    options={positions.map((p) => ({ value: p._id, label: p.title }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Assign Mentor</label>
                  <Select
                    value={internForm.mentorId}
                    onChange={(val) => setInternForm({ ...internForm, mentorId: val })}
                    placeholder="Optional..."
                    options={[
                      { value: '', label: 'Unassigned' },
                      ...mentors.map((m) => ({ value: m._id, label: m.name })),
                    ]}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Duration</label>
                  <input
                    type="text"
                    value={internForm.duration}
                    onChange={(e) => setInternForm({ ...internForm, duration: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Joining Date <span className="text-rose-500">*</span></label>
                  <DatePicker value={internForm.startDate} onChange={(v) => setInternForm({ ...internForm, startDate: v })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Expected End Date <span className="text-rose-500">*</span></label>
                  <DatePicker value={internForm.endDate} onChange={(v) => setInternForm({ ...internForm, endDate: v })} minDate={internForm.startDate} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Work Mode</label>
                  <Select
                    value={internForm.workMode}
                    onChange={(val) => setInternForm({ ...internForm, workMode: val })}
                    options={[
                      { value: 'Onsite', label: 'Onsite' },
                      { value: 'Remote', label: 'Remote' },
                      { value: 'Hybrid', label: 'Hybrid' },
                    ]}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Status</label>
                  <Select
                    value={internForm.status}
                    onChange={(val) => setInternForm({ ...internForm, status: val })}
                    options={[
                      { value: 'Upcoming', label: 'Upcoming' },
                      { value: 'Active', label: 'Active' },
                      { value: 'On Leave', label: 'On Leave' },
                    ]}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddInternOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 dark:border-zinc-700 dark:text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createInternMutation.isPending}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {createInternMutation.isPending ? 'Creating...' : 'Create Intern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => removeMutation.mutate(removeTarget._id)}
        loading={removeMutation.isPending}
        title="Remove Intern"
        message={`Remove ${removeTarget?.candidateId?.fullName || removeTarget?.internshipCode} from active internships? Their linked login account will be deactivated (Inactive) while preserving all historical tasks, submissions, and reports.`}
        confirmText="Remove Intern"
      />
    </div>
  );
};
