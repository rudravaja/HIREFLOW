import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  CheckCircle2,
  CalendarPlus,
  XCircle,
  UserPlus,
  AlertTriangle,
  Star,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldOff,
  Eye,
  EyeOff,
} from 'lucide-react';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';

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
import { api, getErrorMessage } from '../../services/api';
import { validatePassword } from '../../utils/passwordPolicy';
import { PasswordRulesChecklist } from '../../components/common/PasswordRulesChecklist';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { FormModal } from '../../components/common/FormModal';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';
import { Select } from '../../components/common/Select';

const convertSchema = z.object({
  departmentId: z.string().min(1, 'Department is required'),
  designation: z.string().min(2, 'Designation is required'),
  employmentType: z.enum(['Full-time', 'Part-time', 'Contract']),
  joiningDate: z.string().min(1, 'Joining date is required'),
  salary: z.string().optional(),
  reportingManagerId: z.string().optional(),
  offerStatus: z.enum(['Pending', 'Issued', 'Accepted']),
});

export const InternshipDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'admin';

  const [noteText, setNoteText] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewSummary, setReviewSummary] = useState('');

  const [actionModal, setActionModal] = useState(null); // 'complete' | 'extend' | 'terminate'
  const [actionRemarks, setActionRemarks] = useState('');
  const [newEndDate, setNewEndDate] = useState('');
  const [terminationReason, setTerminationReason] = useState('');
  const [convertOpen, setConvertOpen] = useState(false);

  const [accountModalMode, setAccountModalMode] = useState(null); // 'create' | 'resend' | null
  const [accountTempPassword, setAccountTempPassword] = useState('');
  const [showAccountTempPwd, setShowAccountTempPwd] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['internship-detail', id],
    queryFn: async () => (await api.get(`/internships/${id}`)).data.data,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments-active'],
    queryFn: async () => (await api.get('/departments?isActive=true')).data.data,
    enabled: isAdmin && convertOpen,
  });

  const { data: managers = [] } = useQuery({
    queryKey: ['assignable-managers'],
    queryFn: async () => (await api.get('/users/assignable')).data.data,
    enabled: isAdmin && convertOpen,
  });

  const addNoteMutation = useMutation({
    mutationFn: () => api.post(`/internships/${id}/progress-notes`, { note: noteText }),
    onSuccess: () => {
      toast.success('Progress note added');
      setNoteText('');
      queryClient.invalidateQueries({ queryKey: ['internship-detail', id] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const addReviewMutation = useMutation({
    mutationFn: () =>
      api.post(`/internships/${id}/reviews`, { rating: reviewRating, summary: reviewSummary }),
    onSuccess: () => {
      toast.success('Performance review saved');
      setReviewSummary('');
      queryClient.invalidateQueries({ queryKey: ['internship-detail', id] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const completionMutation = useMutation({
    mutationFn: () =>
      api.post(`/internships/${id}/completion`, {
        action: actionModal,
        remarks: actionRemarks,
        newEndDate: actionModal === 'extend' ? newEndDate : undefined,
        terminationReason: actionModal === 'terminate' ? terminationReason : undefined,
      }),
    onSuccess: () => {
      toast.success('Internship status updated');
      setActionModal(null);
      queryClient.invalidateQueries({ queryKey: ['internship-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-internship-overview'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const convertForm = useForm({
    resolver: zodResolver(convertSchema),
    defaultValues: {
      employmentType: 'Full-time',
      offerStatus: 'Issued',
      joiningDate: new Date().toISOString().split('T')[0],
    },
  });

  const convertMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        ...values,
        salary: values.salary ? Number(values.salary) : null,
      };
      return (await api.post(`/internships/${id}/convert`, payload)).data;
    },
    onSuccess: () => {
      toast.success('Intern converted to Employee! Onboarding checklist generated.');
      setConvertOpen(false);
      queryClient.invalidateQueries({ queryKey: ['internship-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const createAccountMutation = useMutation({
    mutationFn: async () => {
      const trimmed = accountTempPassword.trim();
      if (trimmed) {
        const pwdError = validatePassword(trimmed);
        if (pwdError) throw new Error(pwdError);
      }
      return (
        await api.post(`/internships/${id}/create-account`, {
          temporaryPassword: trimmed || '',
        })
      ).data;
    },
    onSuccess: (res) => {
      const emailStatus = res?.data?.credentialsEmailStatus;
      if (emailStatus === 'failed') {
        toast.warning(res?.message || 'Account created, but sending credentials email failed.');
      } else {
        toast.success(res?.message || 'Intern account created and credentials sent.');
      }
      setAccountModalMode(null);
      setAccountTempPassword('');
      setShowAccountTempPwd(false);
      queryClient.invalidateQueries({ queryKey: ['internship-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const resendCredentialsMutation = useMutation({
    mutationFn: async () => {
      const trimmed = accountTempPassword.trim();
      if (trimmed) {
        const pwdError = validatePassword(trimmed);
        if (pwdError) throw new Error(pwdError);
      }
      return (
        await api.post(`/internships/${id}/resend-credentials`, {
          temporaryPassword: trimmed || '',
        })
      ).data;
    },
    onSuccess: (res) => {
      const emailStatus = res?.data?.credentialsEmailStatus;
      if (emailStatus === 'failed') {
        toast.warning(res?.message || 'Password reset, but email delivery failed.');
      } else {
        toast.success(res?.message || 'New temporary password sent via email.');
      }
      setAccountModalMode(null);
      setAccountTempPassword('');
      setShowAccountTempPwd(false);
      queryClient.invalidateQueries({ queryKey: ['internship-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deactivateAccountMutation = useMutation({
    mutationFn: async () => (await api.patch(`/internships/${id}/deactivate-account`)).data,
    onSuccess: (res) => {
      toast.success(res?.message || 'Intern account deactivated.');
      setDeactivateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['internship-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (isLoading) return <LoadingSkeleton rows={8} />;

  const intern = data?.internship;
  const employee = data?.employee;
  if (!intern) return null;

  const daysRemaining = Math.ceil(
    (new Date(intern.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  );
  const showEndingAlert = intern.status === 'Active' && daysRemaining <= 7;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${intern.candidateId?.fullName} — ${intern.internshipCode}`}
        subtitle={`${intern.positionId?.title} · ${intern.departmentId?.name} Department`}
        breadcrumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Internships', to: '/internships' },
          { label: intern.internshipCode },
        ]}
        actions={
          isAdmin && (
            <>
              {intern.status === 'Active' && (
                <>
                  <button
                    type="button"
                    onClick={() => setActionModal('extend')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:hover:bg-[#18181B]"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" /> Extend
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionModal('complete')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve Completion
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionModal('terminate')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-[#FB7185]/30 dark:bg-[#FB7185]/15 dark:text-[#FB7185] dark:hover:bg-[#FB7185]/25"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Terminate
                  </button>
                </>
              )}
              {!employee && intern.status !== 'Terminated' && (
                <button
                  type="button"
                  onClick={() => {
                    convertForm.reset({
                      departmentId: intern.departmentId?._id || '',
                      designation: intern.positionId?.title?.replace(/\s*Intern$/i, '') || '',
                      employmentType: 'Full-time',
                      joiningDate: new Date().toISOString().split('T')[0],
                      salary: '150000',
                      offerStatus: 'Issued',
                    });
                    setConvertOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Convert to Employee
                </button>
              )}
            </>
          )
        }
      />

      {showEndingAlert && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-800 dark:border-[#FBBF24]/30 dark:bg-[#FBBF24]/10 dark:text-[#FBBF24]">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">
              Upcoming Internship Completion ({daysRemaining <= 0 ? 'End date reached' : `in ${daysRemaining} day(s)`})
            </p>
            <p className="mt-0.5">
              Please review internship performance and manually approve completion, extend, or convert to full-time employee.
            </p>
          </div>
        </div>
      )}

      {employee && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-[#34D399]/30 dark:bg-[#34D399]/10">
          <div>
            <p className="text-sm font-semibold text-emerald-900 dark:text-[#34D399]">
              Converted to Employee ({employee.employeeCode})
            </p>
            <p className="text-xs text-emerald-700 dark:text-[#A1A1AA]">
              {employee.designation} · {employee.departmentId?.name} · Status: {employee.status}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/employees')}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            View in Employees
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Overview & Account Management */}
        <div className="space-y-6">
        <div className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Internship Details
            </h2>
            <StatusBadge status={intern.status} />
          </div>
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Department</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">{intern.departmentId?.name}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Position</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">{intern.positionId?.title}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Mentor</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">{intern.mentorId?.name || 'Unassigned'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Work Mode</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">{intern.workMode}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Start Date</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">
                {new Date(intern.startDate).toLocaleDateString()}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">End Date</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">
                {new Date(intern.endDate).toLocaleDateString()}
              </dd>
            </div>
            {intern.stipend !== null && (
              <div className="flex justify-between">
                <dt className="text-slate-400 dark:text-[#71717A]">Stipend</dt>
                <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">
                  {intern.stipend.toLocaleString()} / mo
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Intern Login Account Card */}
        <div className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              <KeyRound className="h-4 w-4 text-indigo-600 dark:text-[#818CF8]" />
              Intern Login Account
            </h2>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                intern.internUserId
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                  : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'
              }`}
            >
              {intern.internUserId ? 'Created' : 'Not Created'}
            </span>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400 dark:text-[#71717A]">Login Email</dt>
              <dd className="truncate font-medium text-slate-800 dark:text-[#F1F5F9]">
                {intern.internUserId?.email || intern.candidateId?.email || '—'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Password Setup</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">
                {intern.internUserId
                  ? intern.internUserId.mustChangePassword
                    ? 'Change Required'
                    : 'Password Set'
                  : '—'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Activation</dt>
              <dd className="font-medium">
                {intern.internUserId ? (
                  <span
                    className={
                      intern.internUserId.isActive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }
                  >
                    {intern.internUserId.isActive ? 'Active' : 'Inactive'}
                  </span>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Credentials Email</dt>
              <dd className="font-medium">
                {intern.credentialsEmailStatus === 'sent' ? (
                  <span className="text-emerald-600 dark:text-emerald-400">Sent</span>
                ) : intern.credentialsEmailStatus === 'failed' ? (
                  <span className="text-rose-600 dark:text-rose-400">Failed</span>
                ) : (
                  <span className="text-slate-400">Not Sent</span>
                )}
              </dd>
            </div>
            {intern.credentialsEmailStatus === 'failed' && intern.credentialsEmailError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {intern.credentialsEmailError}
              </div>
            )}
          </dl>

          {isAdmin && (
            <div className="flex flex-col gap-2 pt-1">
              {!intern.internUserId ? (
                <button
                  type="button"
                  onClick={() => {
                    setAccountTempPassword('');
                    setShowAccountTempPwd(false);
                    setAccountModalMode('create');
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <Mail className="h-3.5 w-3.5" /> Create Intern Account &amp; Send Login Credentials
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountTempPassword('');
                      setShowAccountTempPwd(false);
                      setAccountModalMode('resend');
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Resend Credentials / Reset Password
                  </button>
                  {intern.internUserId.isActive && (
                    <button
                      type="button"
                      onClick={() => setDeactivateOpen(true)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                    >
                      <ShieldOff className="h-3.5 w-3.5" /> Deactivate Account
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
        </div>

        {/* Right: Progress Notes & Performance Reviews */}
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Progress Notes
            </h2>
            {isAdmin && (
              <div className="mb-4 flex gap-2">
                <input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add weekly progress note..."
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                />
                <button
                  type="button"
                  disabled={!noteText.trim() || addNoteMutation.isPending}
                  onClick={() => addNoteMutation.mutate()}
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Add Note
                </button>
              </div>
            )}
            {!intern.progressNotes?.length ? (
              <p className="text-xs text-slate-400">No progress notes recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {intern.progressNotes.map((n, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-100 p-3 text-xs dark:border-[#27272A]"
                  >
                    <p className="text-slate-800 dark:text-slate-200">{n.note}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {n.addedBy?.name || 'Admin'} · {new Date(n.addedAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Performance Reviews
            </h2>
            {isAdmin && (
              <div className="mb-4 flex flex-col gap-2 sm:flex-row">
                <Select
                  compact
                  value={String(reviewRating)}
                  onChange={(v) => setReviewRating(Number(v))}
                  className="sm:w-36"
                  options={[5, 4, 3, 2, 1].map((r) => ({
                    value: String(r),
                    label: `${r} / 5 Stars`,
                  }))}
                />
                <input
                  value={reviewSummary}
                  onChange={(e) => setReviewSummary(e.target.value)}
                  placeholder="Performance review summary..."
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                />
                <button
                  type="button"
                  disabled={!reviewSummary.trim() || addReviewMutation.isPending}
                  onClick={() => addReviewMutation.mutate()}
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Save Review
                </button>
              </div>
            )}
            {!intern.performanceReviews?.length ? (
              <p className="text-xs text-slate-400">No performance reviews yet.</p>
            ) : (
              <div className="space-y-2.5">
                {intern.performanceReviews.map((r, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-100 p-3 text-xs dark:border-[#27272A]"
                  >
                    <div className="flex items-center gap-1 font-semibold text-amber-500">
                      <Star className="h-3.5 w-3.5 fill-amber-400" /> {r.rating} / 5
                    </div>
                    <p className="mt-1 text-slate-800 dark:text-slate-200">{r.summary}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {r.reviewedBy?.name || 'Reviewer'} · {new Date(r.reviewedAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Completion / Extend / Terminate Modal */}
      <FormModal
        open={Boolean(actionModal)}
        onClose={() => setActionModal(null)}
        title={
          actionModal === 'complete'
            ? 'Approve Internship Completion'
            : actionModal === 'extend'
              ? 'Extend Internship'
              : 'Terminate Internship'
        }
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          {actionModal === 'extend' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                New End Date <span className="text-rose-500">*</span>
              </label>
              <DatePicker
                value={newEndDate}
                onChange={setNewEndDate}
                minDate={getTodayYMD()}
                placeholder="Select new end date"
              />
            </div>
          )}
          {actionModal === 'terminate' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Termination Reason <span className="text-rose-500">*</span>
              </label>
              <input
                value={terminationReason}
                onChange={(e) => setTerminationReason(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Remarks
            </label>
            <textarea
              rows={2}
              value={actionRemarks}
              onChange={(e) => setActionRemarks(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActionModal(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => completionMutation.mutate()}
              disabled={completionMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {completionMutation.isPending ? 'Processing...' : 'Confirm'}
            </button>
          </div>
        </div>
      </FormModal>

      {/* Convert to Employee Modal */}
      <FormModal
        open={convertOpen}
        onClose={() => setConvertOpen(false)}
        title="Convert Intern to Full-Time Employee"
        subtitle={`Preserves ${intern.internshipCode} history and creates an employee + onboarding checklist`}
      >
        <form
          onSubmit={convertForm.handleSubmit((v) => convertMutation.mutate(v))}
          className="space-y-4"
        >
          <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">
            <p>
              <strong>Candidate:</strong> {intern.candidateId?.fullName} ({intern.candidateId?.email})
            </p>
            <p className="mt-0.5 text-slate-500">
              <strong>Previous Department:</strong> {intern.departmentId?.name} ({intern.positionId?.title})
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                New Department <span className="text-rose-500">*</span>
              </label>
              <Select
                value={convertForm.watch('departmentId') || ''}
                onChange={(v) =>
                  convertForm.setValue('departmentId', v, { shouldValidate: true, shouldDirty: true })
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
                Designation <span className="text-rose-500">*</span>
              </label>
              <input
                {...convertForm.register('designation')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Employment Type
              </label>
              <Select
                value={convertForm.watch('employmentType') || 'Full-time'}
                onChange={(v) =>
                  convertForm.setValue('employmentType', v, { shouldValidate: true, shouldDirty: true })
                }
                options={['Full-time', 'Part-time', 'Contract']}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Joining Date <span className="text-rose-500">*</span>
              </label>
              <DatePicker
                value={convertForm.watch('joiningDate') || ''}
                onChange={(v) =>
                  convertForm.setValue('joiningDate', v, { shouldValidate: true, shouldDirty: true })
                }
                minDate={getTodayYMD()}
                placeholder="Select joining date"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Annual Salary
              </label>
              <input
                type="number"
                min={150000}
                step={1000}
                {...convertForm.register('salary')}
                placeholder="150000"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Reporting Manager
              </label>
              <Select
                value={convertForm.watch('reportingManagerId') || ''}
                onChange={(v) =>
                  convertForm.setValue('reportingManagerId', v, { shouldValidate: true, shouldDirty: true })
                }
                placeholder="Select manager"
                options={[
                  { value: '', label: 'Select manager' },
                  ...managers.map((m) => ({ value: m._id, label: m.name })),
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Offer Status
              </label>
              <Select
                value={convertForm.watch('offerStatus') || 'Issued'}
                onChange={(v) =>
                  convertForm.setValue('offerStatus', v, { shouldValidate: true, shouldDirty: true })
                }
                options={['Issued', 'Accepted', 'Pending']}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConvertOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={convertMutation.isPending}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              {convertMutation.isPending ? 'Converting...' : 'Confirm Conversion'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Create Intern Account / Resend Credentials Modal */}
      <FormModal
        open={Boolean(accountModalMode)}
        onClose={() => setAccountModalMode(null)}
        title={
          accountModalMode === 'create'
            ? 'Create Intern Account & Send Login Credentials'
            : 'Resend Login Credentials / Reset Password'
        }
        subtitle="Uses the candidate's existing registered email as login ID"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-[#27272A] dark:bg-[#18181B]">
            <p className="text-slate-700 dark:text-zinc-300">
              <strong>Intern:</strong> {intern.candidateId?.fullName}
            </p>
            <p className="mt-0.5 text-slate-700 dark:text-zinc-300">
              <strong>Mentor:</strong> {intern.mentorId?.name || 'Unassigned'}
            </p>
            <p className="mt-0.5 text-slate-700 dark:text-zinc-300">
              <strong>Role:</strong> {intern.positionId?.title} ({intern.departmentId?.name})
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Intern Login Email (Read-only)
            </label>
            <input
              type="email"
              readOnly
              value={intern.internUserId?.email || intern.candidateId?.email || ''}
              className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600 dark:border-[#27272A] dark:bg-[#18181B]/70 dark:text-zinc-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Temporary Password (optional — auto-generates if empty)
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showAccountTempPwd ? 'text' : 'password'}
                  value={accountTempPassword}
                  onChange={(e) => setAccountTempPassword(e.target.value)}
                  placeholder="Min 8 chars or leave blank"
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                />
                <button
                  type="button"
                  onClick={() => setShowAccountTempPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showAccountTempPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAccountTempPassword(generateStrongPassword(12));
                  setShowAccountTempPwd(true);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:hover:bg-[#27272A]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Generate
              </button>
            </div>
            <PasswordRulesChecklist password={accountTempPassword} optional />
            <p className="mt-1 text-[11px] text-slate-400">
              Temporary password expires in 48 hours and forces a password change on first login.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAccountModalMode(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                createAccountMutation.isPending ||
                resendCredentialsMutation.isPending ||
                Boolean(accountTempPassword.trim() && validatePassword(accountTempPassword.trim()))
              }
              onClick={() =>
                accountModalMode === 'create'
                  ? createAccountMutation.mutate()
                  : resendCredentialsMutation.mutate()
              }
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {createAccountMutation.isPending || resendCredentialsMutation.isPending
                ? 'Sending...'
                : accountModalMode === 'create'
                  ? 'Create & Send Credentials'
                  : 'Reset & Send Credentials'}
            </button>
          </div>
        </div>
      </FormModal>

      <ConfirmationDialog
        open={deactivateOpen}
        onClose={() => setDeactivateOpen(false)}
        onConfirm={() => deactivateAccountMutation.mutate()}
        loading={deactivateAccountMutation.isPending}
        title="Deactivate Intern Account"
        message={`Deactivate the login account for ${intern.candidateId?.fullName} (${intern.internUserId?.email || intern.candidateId?.email})? They will no longer be able to sign in, while all internship history remains intact.`}
        confirmText="Deactivate Account"
      />
    </div>
  );
};
