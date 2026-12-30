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
  Trash2,
  KeyRound,
  RefreshCw,
  Mail,
  EyeOff,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { validatePassword } from '../../utils/passwordPolicy';
import { PasswordRulesChecklist } from '../../components/common/PasswordRulesChecklist';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { DataTable } from '../../components/common/DataTable';
import { SearchBar } from '../../components/common/SearchBar';
import { FilterDropdown } from '../../components/common/FilterDropdown';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FormModal } from '../../components/common/FormModal';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';
import { Select } from '../../components/common/Select';

const internshipSchema = z.object({
  candidateId: z.string().min(1, 'Candidate is required'),
  departmentId: z.string().min(1, 'Department is required'),
  positionId: z.string().min(1, 'Internship position is required'),
  mentorId: z.string().min(1, 'Assigned mentor is required'),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  duration: z.string().optional(),
  stipend: z.string().optional(),
  workMode: z.enum(['Onsite', 'Remote', 'Hybrid']),
  status: z.enum(['Upcoming', 'Active', 'Completed', 'Terminated']),
  notes: z.string().optional(),
  createInternAccount: z.boolean().optional(),
  enableMentorAccess: z.boolean().optional(),
  mentorPortalRole: z.enum(['mentor', 'guide']).optional(),
  temporaryPassword: z
    .string()
    .optional()
    .refine((v) => !v || !v.trim() || !validatePassword(v.trim()), {
      message:
        'Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.',
    }),
});

const generateStrongPassword = (length = 12) => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;
  const buf = new Uint32Array(length);
  window.crypto.getRandomValues(buf);
  const chars = [
    upper[buf[0] % upper.length],
    lower[buf[1] % lower.length],
    digits[buf[2] % digits.length],
    symbols[buf[3] % symbols.length],
  ];
  for (let i = 4; i < length; i += 1) {
    chars.push(all[buf[i] % all.length]);
  }
  return chars.join('');
};

const positionSchema = z.object({
  title: z.string().min(2, 'Position title is required'),
  departmentId: z.string().min(1, 'Department is required'),
  description: z.string().optional(),
});

const DURATION_OPTIONS = [
  { value: '', label: 'Select duration (max 6 months)' },
  { value: '1 Month', label: '1 Month' },
  { value: '2 Months', label: '2 Months' },
  { value: '3 Months', label: '3 Months' },
  { value: '4 Months', label: '4 Months' },
  { value: '5 Months', label: '5 Months' },
  { value: '6 Months', label: '6 Months' },
];

const parseDurationMonths = (durationStr = '') => {
  const match = String(durationStr).trim().match(/^(\d+)\s*(month|months|mo|m)?$/i);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) && n > 0 && n <= 6 ? n : null;
};

const addMonthsToYMD = (ymd, months) => {
  if (!ymd || !months) return '';
  const [y, m, d] = String(ymd).split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d);
  dt.setMonth(dt.getMonth() + months);
  if (dt.getDate() !== d) {
    dt.setDate(0);
  }
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const InternshipsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'admin';

  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(Boolean(searchParams.get('createFor')));

  const closeCreateModal = () => {
    setCreateOpen(false);
    setShowTempPassword(false);
    if (searchParams.has('createFor')) {
      const next = new URLSearchParams(searchParams);
      next.delete('createFor');
      setSearchParams(next, { replace: true });
    }
  };
  const [posModalOpen, setPosModalOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [showTempPassword, setShowTempPassword] = useState(false);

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
    queryFn: async () =>
      (await api.get('/users/assignable?role=guide,mentor,interviewer,recruiter')).data.data,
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
      createInternAccount: true,
      enableMentorAccess: true,
      mentorPortalRole: 'mentor',
      temporaryPassword: '',
    },
  });

  const selectedCandidateId = internForm.watch('candidateId');
  const selectedCandidate = candidates.find((c) => c._id === selectedCandidateId) || null;
  const selectedMentorId = internForm.watch('mentorId');
  const selectedMentor = mentors.find((m) => m._id === selectedMentorId) || null;
  const {
    data: mentorAccessStatus,
    isFetching: checkingMentorAccess,
    isError: mentorAccessError,
  } = useQuery({
    queryKey: ['mentor-access-status', selectedMentorId],
    queryFn: async () => (await api.get(`/users/${selectedMentorId}/access-status`)).data.data,
    enabled: Boolean(selectedMentorId && isAdmin && createOpen),
    staleTime: 0,
  });

  const liveAccountExists = Boolean(mentorAccessStatus?.exists);
  const liveAccountActive = Boolean(mentorAccessStatus?.isActive);
  const liveHasValidCredentials = Boolean(mentorAccessStatus?.hasValidCredentials);
  const liveIsPendingActivation = Boolean(mentorAccessStatus?.isPendingActivation);
  const liveMentorRoles = Array.isArray(mentorAccessStatus?.roles)
    ? mentorAccessStatus.roles
    : [];
  const hasGuideRole = Boolean(mentorAccessStatus?.hasGuideRole ?? liveMentorRoles.includes('guide'));
  const hasMentorRole = Boolean(mentorAccessStatus?.hasMentorRole ?? liveMentorRoles.includes('mentor'));
  const hasGuideAccess = liveAccountActive && liveHasValidCredentials && hasGuideRole;
  const hasMentorAccess = liveAccountActive && liveHasValidCredentials && hasMentorRole;
  const hasExistingPanelAccess = hasGuideAccess || hasMentorAccess;

  const mentorPortalRole = internForm.watch('mentorPortalRole') || 'mentor';
  const targetRoleLabel = mentorPortalRole === 'guide' ? 'Guide' : 'Mentor';
  const hasTargetPanelAccess = mentorPortalRole === 'guide' ? hasGuideAccess : hasMentorAccess;
  const existingPanelLabel =
    hasGuideAccess && hasMentorAccess
      ? 'Guide & Mentor'
      : hasGuideAccess
      ? 'Guide'
      : hasMentorAccess
      ? 'Mentor'
      : targetRoleLabel;

  const enableMentorAccess = internForm.watch('enableMentorAccess') !== false;
  const createAccountEnabled = internForm.watch('createInternAccount') !== false;
  const selectedDept = internForm.watch('departmentId');
  const filteredPositions = selectedDept
    ? positions.filter((p) => String(p.departmentId?._id || p.departmentId) === selectedDept)
    : positions;

  const createInternMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        ...values,
        stipend: values.stipend ? Number(values.stipend) : null,
        createInternAccount: values.createInternAccount !== false,
        enableMentorAccess: hasTargetPanelAccess ? false : values.enableMentorAccess !== false,
        mentorPortalRole: hasTargetPanelAccess ? undefined : values.mentorPortalRole || 'mentor',
        temporaryPassword: values.temporaryPassword?.trim() || '',
      };
      return (await api.post('/internships', payload)).data;
    },
    onSuccess: (res) => {
      const emailStatus = res?.meta?.credentialsEmailStatus;
      const mentorEmailFailed =
        res?.meta?.mentorAccess?.accessGranted && res?.meta?.mentorAccess?.emailSent === false;
      if (emailStatus === 'failed' || mentorEmailFailed) {
        toast.warning(
          res?.message ||
            'Account created/updated, but email delivery failed. Please verify SMTP settings.'
        );
      } else {
        toast.success(
          res?.message || 'Intern account created and login credentials sent.'
        );
      }
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-mentors'] });
      queryClient.invalidateQueries({ queryKey: ['admin-internship-overview'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      closeCreateModal();
      internForm.reset({
        candidateId: '',
        workMode: 'Hybrid',
        status: 'Active',
        startDate: new Date().toISOString().split('T')[0],
        duration: '3 Months',
        createInternAccount: true,
        enableMentorAccess: true,
        mentorPortalRole: 'mentor',
        temporaryPassword: '',
      });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const removeInternMutation = useMutation({
    mutationFn: (id) => api.delete(`/internships/${id}`),
    onSuccess: (res) => {
      toast.success(res?.data?.message || 'Intern removed and user account deactivated');
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-internship-overview'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] });
      setRemoveTarget(null);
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
      key: 'accountStatus',
      label: 'Account',
      render: (row) => {
        const u = row.internUserId;
        if (!u) {
          return (
            <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
              Not Created
            </span>
          );
        }
        return (
          <div className="flex flex-col gap-0.5">
            <span
              className={`inline-flex w-fit rounded-full px-2 py-0.5 text-[11px] font-medium ${
                u.isActive
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
              }`}
            >
              {u.isActive ? 'Active' : 'Inactive'}
            </span>
            <span className="text-[10px] text-slate-500 dark:text-zinc-400">
              {u.mustChangePassword ? 'Password Reset Pending' : 'Password Set'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => navigate(`/internships/${row._id}`)}
            className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:bg-[#818CF8]/15 dark:hover:text-[#818CF8]"
          >
            <Eye className="h-3.5 w-3.5" /> Manage
          </button>
          {isAdmin && row.status !== 'Discontinued' && (
            <button
              type="button"
              onClick={() => setRemoveTarget(row)}
              className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-rose-600 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FB7185]"
              title="Remove Intern & Deactivate Login"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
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
        onClose={closeCreateModal}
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
                Candidate <span className="text-rose-500">*</span>
              </label>
              <Select
                value={internForm.watch('candidateId') || ''}
                onChange={(v) =>
                  internForm.setValue('candidateId', v, { shouldValidate: true, shouldDirty: true })
                }
                placeholder="Select candidate"
                options={[
                  { value: '', label: 'Select candidate' },
                  ...candidates.map((c) => ({
                    value: c._id,
                    label: `${c.fullName} (${c.candidateCode})`,
                  })),
                ]}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Department <span className="text-rose-500">*</span>
              </label>
              <Select
                value={internForm.watch('departmentId') || ''}
                onChange={(v) =>
                  internForm.setValue('departmentId', v, { shouldValidate: true, shouldDirty: true })
                }
                placeholder="Select department"
                options={[
                  { value: '', label: 'Select department' },
                  ...departments.map((d) => ({ value: d._id, label: d.name })),
                ]}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Internship Position <span className="text-rose-500">*</span>
              </label>
              <Select
                value={internForm.watch('positionId') || ''}
                onChange={(v) =>
                  internForm.setValue('positionId', v, { shouldValidate: true, shouldDirty: true })
                }
                placeholder="Select position"
                options={[
                  { value: '', label: 'Select position' },
                  ...filteredPositions.map((p) => ({ value: p._id, label: p.title })),
                ]}
              />
              {selectedDept && filteredPositions.length === 0 && (
                <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                  No positions found for this department. Add one under Manage Positions.
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Assigned Mentor <span className="text-rose-500">*</span>
              </label>
              <Select
                value={internForm.watch('mentorId') || ''}
                onChange={(v) =>
                  internForm.setValue('mentorId', v, { shouldValidate: true, shouldDirty: true })
                }
                placeholder="Select mentor"
                options={[
                  { value: '', label: 'Select mentor' },
                  ...mentors.map((m) => ({
                    value: m._id,
                    label: `${m.name} (${m.role})`,
                  })),
                ]}
              />
              {internForm.formState.errors.mentorId && (
                <p className="mt-1 text-xs text-rose-500">
                  {internForm.formState.errors.mentorId.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Duration (Max 6 Months)
              </label>
              <Select
                value={internForm.watch('duration') || ''}
                onChange={(v) => {
                  internForm.setValue('duration', v, { shouldValidate: true, shouldDirty: true });
                  const months = parseDurationMonths(v);
                  const start = internForm.getValues('startDate');
                  if (start && months) {
                    const computedEnd = addMonthsToYMD(start, months);
                    if (computedEnd) {
                      internForm.setValue('endDate', computedEnd, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                    }
                  }
                }}
                options={DURATION_OPTIONS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Monthly Stipend (optional)
              </label>
              <input
                type="number"
                min={1000}
                step={1000}
                {...internForm.register('stipend')}
                placeholder="15000"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Start Date <span className="text-rose-500">*</span>
              </label>
              <DatePicker
                value={internForm.watch('startDate') || ''}
                onChange={(v) => {
                  internForm.setValue('startDate', v, { shouldValidate: true, shouldDirty: true });
                  const months = parseDurationMonths(internForm.getValues('duration'));
                  if (v && months) {
                    const computedEnd = addMonthsToYMD(v, months);
                    if (computedEnd) {
                      internForm.setValue('endDate', computedEnd, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                    }
                  } else if (v) {
                    const currentEnd = internForm.getValues('endDate');
                    const maxEnd = addMonthsToYMD(v, 6);
                    if (currentEnd && maxEnd && currentEnd > maxEnd) {
                      internForm.setValue('endDate', maxEnd, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                    }
                  }
                }}
                minDate={getTodayYMD()}
                placeholder="Select start date"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                End Date <span className="text-rose-500">*</span>
              </label>
              <DatePicker
                value={internForm.watch('endDate') || ''}
                onChange={(v) =>
                  internForm.setValue('endDate', v, { shouldValidate: true, shouldDirty: true })
                }
                minDate={internForm.watch('startDate') || getTodayYMD()}
                maxDate={
                  internForm.watch('startDate')
                    ? addMonthsToYMD(internForm.watch('startDate'), 6)
                    : undefined
                }
                placeholder="Select end date"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Work Mode
              </label>
              <Select
                value={internForm.watch('workMode') || 'Hybrid'}
                onChange={(v) =>
                  internForm.setValue('workMode', v, { shouldValidate: true, shouldDirty: true })
                }
                options={['Onsite', 'Remote', 'Hybrid']}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Initial Status
              </label>
              <Select
                value={internForm.watch('status') || 'Active'}
                onChange={(v) =>
                  internForm.setValue('status', v, { shouldValidate: true, shouldDirty: true })
                }
                options={['Active', 'Upcoming']}
              />
            </div>
          </div>

          {/* Intern Login Account Creation Section */}
          <div className="space-y-3 rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-500/25 dark:bg-indigo-500/5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-indigo-600 dark:text-[#818CF8]" />
                <span className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Intern Login Account
                </span>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={createAccountEnabled}
                  onChange={(e) =>
                    internForm.setValue('createInternAccount', e.target.checked, {
                      shouldDirty: true,
                    })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Create account &amp; send email
              </label>
            </div>

            {createAccountEnabled && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Intern Login Email (Read-only)
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      readOnly
                      value={selectedCandidate?.email || ''}
                      placeholder="Select a candidate above"
                      className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 py-2 pl-8 pr-3 text-xs text-slate-600 dark:border-[#27272A] dark:bg-[#18181B]/70 dark:text-zinc-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Temporary Password
                  </label>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type={showTempPassword ? 'text' : 'password'}
                        {...internForm.register('temporaryPassword')}
                        placeholder="Auto-generate if empty"
                        className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-8 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowTempPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        title={showTempPassword ? 'Hide password' : 'Show password'}
                      >
                        {showTempPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const pwd = generateStrongPassword(12);
                        internForm.setValue('temporaryPassword', pwd, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                        setShowTempPassword(true);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:hover:bg-[#27272A]"
                      title="Generate strong temporary password"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Generate
                    </button>
                  </div>
                  {internForm.formState.errors.temporaryPassword && (
                    <p className="mt-1 text-xs text-rose-500">
                      {internForm.formState.errors.temporaryPassword.message}
                    </p>
                  )}
                  <PasswordRulesChecklist
                    password={internForm.watch('temporaryPassword') || ''}
                    optional
                  />
                </div>
              </div>
            )}
          </div>

          {/* Mentor/Guide Login Account Section */}
          {selectedMentor && (
            <div
              className={`space-y-3 rounded-xl border p-4 ${
                checkingMentorAccess
                  ? 'border-slate-200 bg-slate-50/70 dark:border-[#27272A] dark:bg-[#18181B]/40'
                  : mentorAccessError
                  ? 'border-rose-200 bg-rose-50/40 dark:border-rose-500/30 dark:bg-rose-500/5'
                  : hasTargetPanelAccess
                  ? 'border-emerald-200/80 bg-emerald-50/40 dark:border-emerald-500/25 dark:bg-emerald-500/5'
                  : liveAccountExists && !liveAccountActive
                  ? 'border-rose-200/80 bg-rose-50/40 dark:border-rose-500/25 dark:bg-rose-500/5'
                  : 'border-amber-200/80 bg-amber-50/40 dark:border-amber-500/25 dark:bg-amber-500/5'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound
                    className={`h-4 w-4 ${
                      checkingMentorAccess
                        ? 'text-slate-500'
                        : hasTargetPanelAccess
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : liveAccountExists && !liveAccountActive
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  />
                  <span className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    {hasTargetPanelAccess ? `${existingPanelLabel} Login Account` : `${targetRoleLabel} Login Account`}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="w-36">
                    <Select
                      compact
                      value={mentorPortalRole}
                      onChange={(v) =>
                        internForm.setValue('mentorPortalRole', v, {
                          shouldValidate: true,
                          shouldDirty: true,
                        })
                      }
                      options={[
                        { value: 'mentor', label: 'Grant Mentor' },
                        { value: 'guide', label: 'Grant Guide' },
                      ]}
                    />
                  </div>
                  {checkingMentorAccess ? (
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Checking permissions...
                    </span>
                  ) : mentorAccessError ? (
                    <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                      Check Failed
                    </span>
                  ) : !liveAccountExists ? (
                    <span className="inline-flex rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
                      Access Not Granted
                    </span>
                  ) : !liveAccountActive ? (
                    <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                      Inactive Account
                    </span>
                  ) : liveIsPendingActivation || !liveHasValidCredentials ? (
                    <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                      Access Not Granted
                    </span>
                  ) : hasTargetPanelAccess ? (
                    <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      Active Account
                    </span>
                  ) : (
                    <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                      Access Not Granted
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Login Email (Read-only)
                  </label>
                  <input
                    type="email"
                    readOnly
                    value={mentorAccessStatus?.email || selectedMentor.email || ''}
                    className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:border-[#27272A] dark:bg-[#18181B]/70 dark:text-zinc-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Account Status
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={
                      checkingMentorAccess
                        ? 'Checking...'
                        : !liveAccountExists
                        ? 'Access Not Granted'
                        : !liveAccountActive
                        ? 'Inactive Account'
                        : liveIsPendingActivation || !liveHasValidCredentials
                        ? 'Pending Activation'
                        : hasTargetPanelAccess
                        ? 'Active Account'
                        : 'Active (No Panel Role)'
                    }
                    className={`w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-medium dark:border-[#27272A] dark:bg-[#18181B]/70 ${
                      !liveAccountExists || !liveAccountActive
                        ? 'text-rose-600 dark:text-rose-400'
                        : hasTargetPanelAccess
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Panel Access
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={
                      checkingMentorAccess
                        ? 'Checking...'
                        : !liveAccountExists
                        ? 'Access Not Granted'
                        : !liveAccountActive
                        ? 'Disabled (Inactive Account)'
                        : liveIsPendingActivation || !liveHasValidCredentials
                        ? 'Access Not Granted'
                        : hasTargetPanelAccess
                        ? 'Already Enabled'
                        : 'Not Enabled'
                    }
                    className={`w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-medium dark:border-[#27272A] dark:bg-[#18181B]/70 ${
                      hasTargetPanelAccess
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  />
                </div>
              </div>

              {checkingMentorAccess ? null : hasTargetPanelAccess ? (
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  This user already has {targetRoleLabel} Panel access with active credentials. No additional credentials are required.
                </p>
              ) : liveAccountExists && !liveAccountActive ? (
                <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                  This account is currently inactive. Activate the existing user in User Management instead of creating a duplicate account.
                </p>
              ) : liveIsPendingActivation || !liveHasValidCredentials ? (
                <p className="text-[11px] font-medium text-amber-800 dark:text-amber-200">
                  Access Not Granted: this user has not completed account activation / password setup yet. Resend the invitation link from User Management.
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] text-amber-800 dark:text-amber-200">
                    This user already has a login account but does not currently have {targetRoleLabel} Panel access. You can enable {targetRoleLabel} access without creating another account.
                  </p>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-200">
                    <input
                      type="checkbox"
                      checked={enableMentorAccess}
                      onChange={(e) =>
                        internForm.setValue('enableMentorAccess', e.target.checked, {
                          shouldDirty: true,
                        })
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    Enable {targetRoleLabel} Panel access (preserve existing email &amp; password)
                  </label>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeCreateModal}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createInternMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {createInternMutation.isPending
                ? 'Creating...'
                : createAccountEnabled
                  ? 'Create Intern Account & Send Login Credentials'
                  : 'Create Internship'}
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
          <Select
            compact
            value={posForm.watch('departmentId') || ''}
            onChange={(v) =>
              posForm.setValue('departmentId', v, { shouldValidate: true, shouldDirty: true })
            }
            placeholder="Department *"
            options={[
              { value: '', label: 'Department *' },
              ...departments.map((d) => ({ value: d._id, label: d.name })),
            ]}
          />
          <button
            type="submit"
            disabled={createPosMutation.isPending}
            className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            Add Position
          </button>
        </form>

        <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto dark:divide-[#27272A]">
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

      <ConfirmationDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => removeInternMutation.mutate(removeTarget._id)}
        loading={removeInternMutation.isPending}
        title="Remove Intern"
        message={`Remove ${removeTarget?.candidateId?.fullName || removeTarget?.internshipCode} from Intern Management? Their linked login account will be deactivated (Inactive) while preserving all historical tasks, submissions, and reports.`}
        confirmText="Remove Intern"
      />
    </div>
  );
};
