import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  Plus,
  GraduationCap,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  Briefcase,
  Eye,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { DataTable } from '../../components/common/DataTable';
import { SearchBar } from '../../components/common/SearchBar';
import { FilterDropdown } from '../../components/common/FilterDropdown';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FormModal } from '../../components/common/FormModal';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';

const internshipSchema = z.object({
  candidateId: z.string().min(1, 'Candidate is required'),
  departmentId: z.string().min(1, 'Department is required'),
  positionId: z.string().min(1, 'Internship position is required'),
  mentorId: z.string().optional(),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  duration: z.string().optional(),
  stipend: z.string().optional(),
  workMode: z.enum(['Onsite', 'Remote', 'Hybrid']),
  status: z.enum(['Upcoming', 'Active', 'Completed', 'Terminated']),
  notes: z.string().optional(),
});

const positionSchema = z.object({
  title: z.string().min(2, 'Position title is required'),
  departmentId: z.string().min(1, 'Department is required'),
  description: z.string().optional(),
});

export const InternshipsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'admin';

  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(Boolean(searchParams.get('createFor')));
  const [posModalOpen, setPosModalOpen] = useState(false);

  const { data: departments = [] } = useQuery({
    queryKey: ['departments-active'],
    queryFn: async () => (await api.get('/departments?isActive=true')).data.data,
  });

  const { data: positions = [] } = useQuery({
    queryKey: ['internship-positions'],
    queryFn: async () => (await api.get('/internship-positions?isActive=true')).data.data,
  });

  const { data: internshipsRes, isLoading } = useQuery({
    queryKey: ['internships', { search, departmentId, status, page }],
    queryFn: async () => {
      const params = new URLSearchParams({ page, limit: 15 });
      if (search) params.set('search', search);
      if (departmentId) params.set('departmentId', departmentId);
      if (status) params.set('status', status);
      return (await api.get(`/internships?${params.toString()}`)).data;
    },
  });

  const { data: candidates = [] } = useQuery({
    queryKey: ['candidates-for-intern'],
    queryFn: async () => (await api.get('/candidates?limit=200')).data.data,
    enabled: isAdmin && createOpen,
  });

  const { data: mentors = [] } = useQuery({
    queryKey: ['assignable-mentors'],
    queryFn: async () => (await api.get('/users/assignable')).data.data,
    enabled: isAdmin && createOpen,
  });

  const internForm = useForm({
    resolver: zodResolver(internshipSchema),
    defaultValues: {
      candidateId: searchParams.get('createFor') || '',
      workMode: 'Hybrid',
      status: 'Active',
      startDate: new Date().toISOString().split('T')[0],
      duration: '3 Months',
    },
  });

  const selectedDept = internForm.watch('departmentId');
  const filteredPositions = selectedDept
    ? positions.filter((p) => String(p.departmentId?._id || p.departmentId) === selectedDept)
    : positions;

  const createInternMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        ...values,
        stipend: values.stipend ? Number(values.stipend) : null,
      };
      return (await api.post('/internships', payload)).data;
    },
    onSuccess: () => {
      toast.success('Internship record created');
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setCreateOpen(false);
      internForm.reset();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const posForm = useForm({ resolver: zodResolver(positionSchema) });
  const createPosMutation = useMutation({
    mutationFn: (values) => api.post('/internship-positions', values),
    onSuccess: () => {
      toast.success('Internship position added');
      queryClient.invalidateQueries({ queryKey: ['internship-positions'] });
      posForm.reset();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const summary = internshipsRes?.meta?.summary || {};

  const columns = [
    {
      key: 'internshipCode',
      label: 'Internship ID',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-[#818CF8]">
          {row.internshipCode}
        </span>
      ),
    },
    {
      key: 'intern',
      label: 'Intern Name',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-[#F1F5F9]">
            {row.candidateId?.fullName || '—'}
          </p>
          <p className="text-xs text-slate-400 dark:text-[#71717A]">{row.candidateId?.email}</p>
        </div>
      ),
    },
    {
      key: 'department',
      label: 'Department',
      render: (row) => row.departmentId?.name || '—',
    },
    {
      key: 'position',
      label: 'Internship Position',
      render: (row) => row.positionId?.title || '—',
    },
    {
      key: 'mentor',
      label: 'Mentor',
      render: (row) => row.mentorId?.name || 'Unassigned',
    },
    {
      key: 'period',
      label: 'Start – End Date',
      render: (row) => (
        <span className="text-xs">
          {new Date(row.startDate).toLocaleDateString()} –{' '}
          {new Date(row.endDate).toLocaleDateString()}
        </span>
      ),
    },
    { key: 'duration', label: 'Duration' },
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
            navigate(`/internships/${row._id}`);
          }}
          className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:bg-[#818CF8]/15 dark:hover:text-[#818CF8]"
        >
          <Eye className="h-3.5 w-3.5" /> Manage
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Internship Management"
        subtitle="Track department-wise interns, mentors, completion reviews, and full-time conversions"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Internships' }]}
        actions={
          isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setPosModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:hover:bg-[#18181B]"
              >
                <Briefcase className="h-4 w-4" /> Positions
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" /> Add Internship
              </button>
            </>
          )
        }
      />

      {/* Internship KPIs */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <DashboardCard title="Total Interns" value={summary.total || 0} icon={GraduationCap} accentColor="indigo" />
        <DashboardCard title="Active" value={summary.Active || 0} icon={CheckCircle2} accentColor="emerald" />
        <DashboardCard title="Upcoming" value={summary.Upcoming || 0} icon={Clock} accentColor="sky" />
        <DashboardCard title="Completed" value={summary.Completed || 0} icon={GraduationCap} accentColor="violet" />
        <DashboardCard title="Terminated" value={summary.Terminated || 0} icon={XCircle} accentColor="rose" />
        <DashboardCard
          title="Pending Reviews"
          value={summary.pendingCompletionReviews || 0}
          icon={AlertCircle}
          accentColor="amber"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchBar
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search intern name, email, ID..."
          className="w-full sm:w-64"
        />
        <FilterDropdown
          value={departmentId}
          onChange={(v) => {
            setDepartmentId(v);
            setPage(1);
          }}
          allLabel="All Departments"
          options={departments.map((d) => ({ value: d._id, label: d.name }))}
        />
        <FilterDropdown
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          allLabel="All Statuses"
          options={['Active', 'Upcoming', 'Completed', 'Terminated'].map((s) => ({
            value: s,
            label: s,
          }))}
        />
      </div>

      <DataTable
        columns={columns}
        data={internshipsRes?.data || []}
        loading={isLoading}
        pagination={internshipsRes?.meta}
        onPageChange={setPage}
        onRowClick={(row) => navigate(`/internships/${row._id}`)}
        emptyTitle="No internships found"
        emptyDescription="Assign a candidate to a department internship to get started."
      />

      {/* Add Internship Modal */}
      <FormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Internship"
        subtitle="Department and Internship Position are tracked separately"
      >
        <form
          onSubmit={internForm.handleSubmit((v) => createInternMutation.mutate(v))}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Candidate *
              </label>
              <select
                {...internForm.register('candidateId')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              >
                <option value="">Select candidate</option>
                {candidates.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.fullName} ({c.candidateCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Department *
              </label>
              <select
                {...internForm.register('departmentId')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              >
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Internship Position *
              </label>
              <select
                {...internForm.register('positionId')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              >
                <option value="">Select position</option>
                {filteredPositions.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Assigned Mentor
              </label>
              <select
                {...internForm.register('mentorId')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              >
                <option value="">Select mentor</option>
                {mentors.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Start Date *
              </label>
              <DatePicker
                value={internForm.watch('startDate') || ''}
                onChange={(v) =>
                  internForm.setValue('startDate', v, { shouldValidate: true, shouldDirty: true })
                }
                minDate={getTodayYMD()}
                placeholder="Select start date"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                End Date *
              </label>
              <DatePicker
                value={internForm.watch('endDate') || ''}
                onChange={(v) =>
                  internForm.setValue('endDate', v, { shouldValidate: true, shouldDirty: true })
                }
                minDate={internForm.watch('startDate') || getTodayYMD()}
                placeholder="Select end date"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Duration
              </label>
              <input
                {...internForm.register('duration')}
                placeholder="e.g. 3 Months"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Monthly Stipend (optional)
              </label>
              <input
                type="number"
                {...internForm.register('stipend')}
                placeholder="15000"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Work Mode
              </label>
              <select
                {...internForm.register('workMode')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              >
                <option value="Onsite">Onsite</option>
                <option value="Remote">Remote</option>
                <option value="Hybrid">Hybrid</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Initial Status
              </label>
              <select
                {...internForm.register('status')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              >
                <option value="Active">Active</option>
                <option value="Upcoming">Upcoming</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createInternMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              {createInternMutation.isPending ? 'Creating...' : 'Create Internship'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Manage Internship Positions Modal */}
      <FormModal
        open={posModalOpen}
        onClose={() => setPosModalOpen(false)}
        title="Internship Positions"
        subtitle="Manage department-specific internship roles"
      >
        <form
          onSubmit={posForm.handleSubmit((v) => createPosMutation.mutate(v))}
          className="mb-5 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-[#27272A] dark:bg-[#121215] sm:grid-cols-3"
        >
          <input
            {...posForm.register('title')}
            placeholder="Position title (e.g. SEO Intern)"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
          />
          <select
            {...posForm.register('departmentId')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
          >
            <option value="">Department *</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={createPosMutation.isPending}
            className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            Add Position
          </button>
        </form>

        <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
          {positions.map((p) => (
            <div key={p._id} className="flex items-center justify-between py-2.5 text-xs">
              <div>
                <p className="font-medium text-slate-900 dark:text-white">{p.title}</p>
                <p className="text-slate-400">{p.departmentId?.name}</p>
              </div>
              <StatusBadge status={p.isActive ? 'Active' : 'Inactive'} />
            </div>
          ))}
        </div>
      </FormModal>
    </div>
  );
};
