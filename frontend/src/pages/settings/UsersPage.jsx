import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  Plus,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  Users as UsersIcon,
  UserCheck,
  UserX,
  UserPlus,
  Mail,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { validatePassword } from '../../utils/passwordPolicy';
import { PasswordRulesChecklist } from '../../components/common/PasswordRulesChecklist';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { DataTable } from '../../components/common/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FormModal } from '../../components/common/FormModal';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { Select } from '../../components/common/Select';

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin (HR)' },
  { value: 'recruiter', label: 'Recruiter' },
  { value: 'interviewer', label: 'Interviewer' },
  { value: 'guide', label: 'Guide (Internship Lead)' },
  { value: 'mentor', label: 'Mentor / Senior Employee' },
];

const userSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  email: z.string().email('Valid email is required'),
  password: z.string().optional(),
  role: z.enum(['admin', 'recruiter', 'interviewer', 'guide', 'mentor']),
  roles: z.array(z.enum(['admin', 'recruiter', 'interviewer', 'guide', 'mentor'])).optional(),
  designation: z.string().optional(),
  isActive: z.boolean().optional(),
});

const generateClientTempPassword = (length = 12) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const arr = new Uint32Array(length);
  window.crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
};

export const UsersPage = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [page, setPage] = useState(1);

  // One-time credential display (shown once after creation or temporary reset, never stored)
  const [oneTimeCreds, setOneTimeCreds] = useState(null);
  const [copied, setCopied] = useState(false);

  // Dedicated Reset Password modal state
  const [resetTarget, setResetTarget] = useState(null);
  const [customResetPassword, setCustomResetPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);

  // Assign / Provision Mentor or Guide modal state
  const [provisionOpen, setProvisionOpen] = useState(false);
  const [provisionEmail, setProvisionEmail] = useState('');
  const [provisionName, setProvisionName] = useState('');
  const [provisionRole, setProvisionRole] = useState('mentor');
  const [provisionDesignation, setProvisionDesignation] = useState('');

  const isEditingSelf = Boolean(editingUser && String(editingUser._id) === String(user?._id));

  const { data: usersRes, isLoading } = useQuery({
    queryKey: ['users', { page }],
    queryFn: async () => (await api.get(`/users?page=${page}&limit=20`)).data,
    staleTime: 0,
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(userSchema),
    defaultValues: { role: 'recruiter', isActive: true },
  });

  const saveMutation = useMutation({
    mutationFn: async (values) => {
      if (editingUser) {
        const payload = {
          name: values.name,
          email: values.email,
          designation: values.designation,
        };
        if (!isEditingSelf) {
          const selectedRoles = Array.isArray(values.roles) && values.roles.length > 0 ? values.roles : [values.role];
          payload.role = selectedRoles.includes(values.role) ? values.role : selectedRoles[0];
          payload.roles = selectedRoles;
          payload.isActive = values.isActive;
        }
        return { isEdit: true, res: (await api.patch(`/users/${editingUser._id}`, payload)).data };
      }
      const pwdError = validatePassword(values.password || '');
      if (pwdError) {
        throw new Error(pwdError);
      }
      const res = (await api.post('/users', values)).data;
      return {
        isEdit: false,
        res,
        createdPassword: values.password,
      };
    },
    onSuccess: (result) => {
      toast.success(result.isEdit ? 'User updated' : 'User created');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      queryClient.invalidateQueries({ queryKey: ['internship-detail'] });
      queryClient.invalidateQueries({ queryKey: ['admin-internship-overview'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-interviewers'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-recruiters'] });
      setModalOpen(false);
      setEditingUser(null);
      setShowPassword(false);
      if (!result.isEdit && result.createdPassword) {
        setCopied(false);
        setOneTimeCreds({
          title: 'Account Created — One-Time Credentials',
          name: result.res?.data?.name,
          email: result.res?.data?.email,
          role: result.res?.data?.role,
          password: result.createdPassword,
        });
      }
      reset();
    },
    onError: (err) => toast.error(getErrorMessage(err, err.message)),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async ({ id, password }) => {
      return (await api.post(`/users/${id}/reset-password`, { password })).data;
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] });
      const tempPwd = res?.data?.temporaryPassword;
      const targetUser = res?.data?.user || resetTarget;
      setResetTarget(null);
      setCustomResetPassword('');
      setShowResetPassword(false);
      if (tempPwd) {
        setCopied(false);
        setOneTimeCreds({
          title: 'Password Reset — Temporary Credentials',
          name: targetUser?.name,
          email: targetUser?.email,
          role: targetUser?.role,
          password: tempPwd,
        });
      } else {
        toast.success(`Password updated for ${targetUser?.name || 'user'}`);
      }
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }) => api.patch(`/users/${id}`, { isActive }),
    onSuccess: (res, vars) => {
      toast.success(vars.isActive ? 'Account activated' : 'Account deactivated');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-mentors'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-interviewers'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-recruiters'] });
      queryClient.invalidateQueries({ queryKey: ['mentor-access-status'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/users/${id}`),
    onSuccess: (res) => {
      toast.success(res?.data?.message || 'User deleted');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['internships'] });
      queryClient.invalidateQueries({ queryKey: ['internship-detail'] });
      queryClient.invalidateQueries({ queryKey: ['admin-internship-overview'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-interviewers'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-recruiters'] });
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const provisionMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/users/provision-role', {
          email: provisionEmail.trim(),
          name: provisionName.trim(),
          roleToGrant: provisionRole,
          designation: provisionDesignation.trim(),
        })
      ).data,
    onSuccess: (res) => {
      const emailFailed = res?.data?.created && res?.data?.emailSent === false;
      if (emailFailed) {
        toast.warning(res?.message || 'Account created, but invitation email failed.');
      } else {
        toast.success(res?.message || 'Role updated successfully.');
      }
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-mentors'] });
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] });
      setProvisionOpen(false);
      setProvisionEmail('');
      setProvisionName('');
      setProvisionRole('mentor');
      setProvisionDesignation('');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const resendInviteMutation = useMutation({
    mutationFn: async (id) => (await api.post(`/users/${id}/resend-invite`)).data,
    onSuccess: (res) => {
      if (res?.data?.emailSent === false) {
        toast.warning(res?.message || 'Link regenerated, but email delivery failed.');
      } else {
        toast.success(res?.message || 'Invitation email resent.');
      }
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const sendResetLinkMutation = useMutation({
    mutationFn: async (id) => (await api.post(`/users/${id}/send-reset-link`)).data,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      if (res?.data?.emailSent === false) {
        toast.warning(res?.message || 'Link generated, but email delivery failed.');
      } else {
        toast.success(res?.message || 'Password setup link sent via email.');
      }
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const handleCopyCredentials = async () => {
    if (!oneTimeCreds) return;
    const text = `HireFlow Login Credentials\nName: ${oneTimeCreds.name}\nEmail: ${oneTimeCreds.email}\nPassword: ${oneTimeCreds.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success('Credentials copied to clipboard');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Unable to copy automatically. Please copy manually.');
    }
  };

  const onUserFormSubmit = (values) => {
    if (!editingUser) {
      const pwdError = validatePassword(values.password || '');
      if (pwdError) {
        setError('password', { message: pwdError });
        return;
      }
    }
    saveMutation.mutate(values);
  };

  const columns = [
    {
      key: 'name',
      label: 'Name',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-[#F1F5F9]">{row.name}</p>
          <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Roles',
      render: (row) => {
        const list = Array.isArray(row.roles) && row.roles.length > 0 ? row.roles : [row.role];
        return (
          <div className="flex flex-wrap gap-1">
            {list.map((r) => (
              <StatusBadge key={r} status={r} />
            ))}
          </div>
        );
      },
    },
    { key: 'designation', label: 'Designation', render: (row) => row.designation || '—' },
    {
      key: 'isActive',
      label: 'Status',
      render: (row) =>
        row.accountStatus === 'PENDING_ACTIVATION' ? (
          <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
            Pending Activation
          </span>
        ) : (
          <StatusBadge status={row.isActive ? 'Active' : 'Inactive'} />
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        const isSelf = String(row._id) === String(user?._id);
        return (
          <div className="flex items-center gap-1">
            {!row.isActive && !isSelf && (
              <button
                type="button"
                disabled={toggleActiveMutation.isPending}
                onClick={() => toggleActiveMutation.mutate({ id: row._id, isActive: true })}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50/80 px-2 py-1 text-[11px] font-medium text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                title="Activate Account"
              >
                <UserCheck className="h-3.5 w-3.5" /> Activate
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingUser(row);
                setShowPassword(false);
                reset({
                  name: row.name,
                  email: row.email,
                  password: '',
                  role: row.role,
                  roles: Array.isArray(row.roles) && row.roles.length > 0 ? row.roles : [row.role],
                  designation: row.designation || '',
                  isActive: row.isActive,
                });
                setModalOpen(true);
              }}
              className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#818CF8]"
              title="Edit User"
            >
              <Edit2 className="h-4 w-4" />
            </button>
            {row.accountStatus === 'PENDING_ACTIVATION' && (
              <button
                type="button"
                disabled={resendInviteMutation.isPending}
                onClick={() => resendInviteMutation.mutate(row._id)}
                className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-emerald-600 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-emerald-400"
                title="Resend Set Password Invitation"
              >
                <Mail className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setResetTarget(row);
                setCustomResetPassword('');
                setShowResetPassword(false);
              }}
              className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-amber-600 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FBBF24]"
              title="Reset Password"
            >
              <KeyRound className="h-4 w-4" />
            </button>
            {!isSelf && (
              <button
                type="button"
                onClick={() => setDeleteTarget(row)}
                className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-rose-600 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FB7185]"
                title={row.isActive ? 'Deactivate User' : 'Permanently Delete User'}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  const userSummary = usersRes?.meta?.summary || {
    totalUsers: usersRes?.meta?.total || 0,
    activeUsers: (usersRes?.data || []).filter((u) => u.isActive).length,
    inactiveUsers: (usersRes?.data || []).filter((u) => !u.isActive).length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        subtitle="Manage Admin, Recruiter, Interviewer, Guide, and Mentor accounts & RBAC permissions"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Users' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setProvisionEmail('');
                setProvisionName('');
                setProvisionRole('mentor');
                setProvisionDesignation('');
                setProvisionOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-sm font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
            >
              <UserPlus className="h-4 w-4" /> Assign Mentor / Guide
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingUser(null);
                setShowPassword(false);
                reset({
                  name: '',
                  email: '',
                  password: '',
                  role: 'recruiter',
                  roles: ['recruiter'],
                  designation: '',
                  isActive: true,
                });
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Add User
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <DashboardCard
          title="Total Users"
          value={userSummary.totalUsers ?? 0}
          icon={UsersIcon}
          accentColor="indigo"
        />
        <DashboardCard
          title="Active Users"
          value={userSummary.activeUsers ?? 0}
          icon={UserCheck}
          accentColor="emerald"
        />
        <DashboardCard
          title="Inactive Users"
          value={userSummary.inactiveUsers ?? 0}
          icon={UserX}
          accentColor="rose"
        />
      </div>

      <DataTable
        columns={columns}
        data={usersRes?.data || []}
        loading={isLoading}
        pagination={usersRes?.meta}
        onPageChange={setPage}
      />

      {/* Create / Edit User Modal */}
      <FormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setShowPassword(false);
        }}
        title={editingUser ? 'Edit User' : 'Create User'}
      >
        <form onSubmit={handleSubmit(onUserFormSubmit)} autoComplete="off" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                {...register('name')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
              {errors.name && <p className="mt-1 text-xs text-rose-500">{errors.name.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Email <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                autoComplete="off"
                {...register('email')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
              {errors.email && <p className="mt-1 text-xs text-rose-500">{errors.email.message}</p>}
            </div>
            {editingUser ? (
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Assigned Roles <span className="text-rose-500">*</span> (select one or more)
                </label>
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-[#27272A] dark:bg-[#18181B] sm:grid-cols-3">
                  {ROLE_OPTIONS.map((opt) => {
                    const currentRoles = watch('roles') || [watch('role')];
                    const checked = currentRoles.includes(opt.value);
                    const lockedSelfAdmin = isEditingSelf && opt.value === 'admin';
                    return (
                      <label
                        key={opt.value}
                        className={`flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-200 ${
                          lockedSelfAdmin ? 'opacity-60' : ''
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={lockedSelfAdmin}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? Array.from(new Set([...currentRoles, opt.value]))
                              : currentRoles.filter((r) => r !== opt.value);
                            if (next.length === 0) {
                              toast.error('At least one role must remain assigned.');
                              return;
                            }
                            setValue('roles', next, { shouldValidate: true, shouldDirty: true });
                            if (!next.includes(watch('role'))) {
                              setValue('role', next[0], { shouldValidate: true, shouldDirty: true });
                            }
                          }}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                  Removing a role revokes dashboard access without deleting the user or any historical data.
                </p>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Role <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={watch('role') || 'recruiter'}
                  onChange={(v) => {
                    setValue('role', v, { shouldValidate: true, shouldDirty: true });
                    setValue('roles', [v], { shouldValidate: true, shouldDirty: true });
                  }}
                  options={ROLE_OPTIONS}
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Designation
              </label>
              <input
                {...register('designation')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>

            {!editingUser && (
              <div className="sm:col-span-2">
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Initial Password <span className="text-rose-500">*</span> (min 8 chars)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const temp = generateClientTempPassword(12);
                      setValue('password', temp, { shouldValidate: true, shouldDirty: true });
                      setShowPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-[#818CF8]"
                  >
                    <RefreshCw className="h-3 w-3" /> Generate Temporary Password
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    {...register('password')}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-10 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs text-rose-500">{errors.password.message}</p>
                )}
                <PasswordRulesChecklist password={watch('password') || ''} />
              </div>
            )}

            {editingUser && (
              <div className="flex items-center gap-2 pt-2 sm:col-span-2">
                <input
                  type="checkbox"
                  id="isActive"
                  disabled={isEditingSelf}
                  {...register('isActive')}
                  className="disabled:cursor-not-allowed disabled:opacity-60"
                />
                <label htmlFor="isActive" className="text-sm text-slate-700 dark:text-slate-300">
                  Account Active
                </label>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              {saveMutation.isPending ? 'Saving...' : 'Save User'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Reset Password Modal */}
      <FormModal
        open={Boolean(resetTarget)}
        onClose={() => {
          setResetTarget(null);
          setCustomResetPassword('');
          setShowResetPassword(false);
        }}
        title={`Reset Password — ${resetTarget?.name || ''}`}
        subtitle={`${resetTarget?.email || ''} · Passwords are securely hashed and never retrieved`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const pwdError = validatePassword(customResetPassword);
            if (pwdError) {
              toast.error(pwdError);
              return;
            }
            resetPasswordMutation.mutate({
              id: resetTarget._id,
              password: customResetPassword,
            });
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              New Password <span className="text-rose-500">*</span> (min 8 chars)
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={showResetPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={customResetPassword}
                  onChange={(e) => setCustomResetPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-10 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                >
                  {showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const pwd = generateClientTempPassword(12);
                  setCustomResetPassword(pwd);
                  setShowResetPassword(true);
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:hover:bg-[#27272A]"
                title="Generate a random strong password"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Generate
              </button>
            </div>
            <PasswordRulesChecklist password={customResetPassword} />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-[#27272A] dark:bg-[#18181B]/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-slate-800 dark:text-[#F1F5F9]">
                  Self-Service Password Setup Link
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                  Email a secure 48-hour link so the user can choose their own password.
                </p>
              </div>
              <button
                type="button"
                disabled={
                  sendResetLinkMutation.isPending ||
                  (!resetTarget?.isActive && resetTarget?.accountStatus !== 'PENDING_ACTIVATION')
                }
                onClick={() => resetTarget && sendResetLinkMutation.mutate(resetTarget._id)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
                title={
                  !resetTarget?.isActive && resetTarget?.accountStatus !== 'PENDING_ACTIVATION'
                    ? 'Activate the account first before sending a password link'
                    : 'Send Password Setup / Reset Link'
                }
              >
                <Mail className="h-3.5 w-3.5" />
                {sendResetLinkMutation.isPending ? 'Sending...' : 'Send Link'}
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                resetPasswordMutation.isPending ||
                Boolean(validatePassword(customResetPassword))
              }
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {resetPasswordMutation.isPending ? 'Resetting...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* One-Time Temporary Credentials Modal */}
      <FormModal
        open={Boolean(oneTimeCreds)}
        onClose={() => setOneTimeCreds(null)}
        title={oneTimeCreds?.title || 'Account Credentials'}
        subtitle="For security, this password is shown only once and cannot be retrieved again."
      >
        {oneTimeCreds && (
          <div className="space-y-4">
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-[#27272A] dark:bg-[#18181B]">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-[#A1A1AA]">User</span>
                <span className="font-medium text-slate-900 dark:text-[#F1F5F9]">
                  {oneTimeCreds.name} ({oneTimeCreds.role})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-[#A1A1AA]">Email</span>
                <span className="font-medium text-slate-900 dark:text-[#F1F5F9]">
                  {oneTimeCreds.email}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-2 dark:border-[#27272A]">
                <span className="text-slate-500 dark:text-[#A1A1AA]">Password</span>
                <span className="font-mono text-sm font-semibold text-indigo-600 dark:text-[#818CF8]">
                  {oneTimeCreds.password}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCopyCredentials}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-[#818CF8]/30 dark:bg-[#818CF8]/15 dark:text-[#818CF8] dark:hover:bg-[#818CF8]/25"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? 'Copied' : 'Copy Credentials'}</span>
              </button>
              <button
                type="button"
                onClick={() => setOneTimeCreds(null)}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </FormModal>

      {/* Assign / Provision Mentor or Guide Modal */}
      <FormModal
        open={provisionOpen}
        onClose={() => setProvisionOpen(false)}
        title="Assign Mentor or Guide Role"
        subtitle="Existing users keep their same email & password. New users receive a secure Set Password email link."
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!provisionEmail.trim()) {
              toast.error('Email address is required');
              return;
            }
            provisionMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Email Address <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              required
              value={provisionEmail}
              onChange={(e) => setProvisionEmail(e.target.value)}
              placeholder="recruiter@company.com or new.mentor@company.com"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Role to Grant <span className="text-rose-500">*</span>
            </label>
            <Select
              value={provisionRole}
              onChange={setProvisionRole}
              options={[
                { value: 'mentor', label: 'Mentor / Senior Employee' },
                { value: 'guide', label: 'Guide (Internship Lead)' },
              ]}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Full Name (required only for new accounts)
            </label>
            <input
              type="text"
              value={provisionName}
              onChange={(e) => setProvisionName(e.target.value)}
              placeholder="Leave blank if user already exists"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Designation (optional)
            </label>
            <input
              type="text"
              value={provisionDesignation}
              onChange={(e) => setProvisionDesignation(e.target.value)}
              placeholder="e.g., Senior Mentor"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProvisionOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={provisionMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {provisionMutation.isPending ? 'Saving...' : 'Assign Role / Send Invite'}
            </button>
          </div>
        </form>
      </FormModal>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteMutation.mutate(deleteTarget._id)}
        loading={deleteMutation.isPending}
        title={deleteTarget?.isActive ? 'Deactivate User' : 'Permanently Delete User'}
        message={
          deleteTarget?.isActive
            ? `Deactivate ${deleteTarget?.name} (${deleteTarget?.email})? Their login access will be disabled. Click Delete again afterwards to permanently delete this user.`
            : `Permanently delete ${deleteTarget?.name} (${deleteTarget?.email})? This action cannot be undone. Their user account will be removed from User Management while historical records remain preserved.`
        }
        confirmText={deleteTarget?.isActive ? 'Deactivate' : 'Delete Permanently'}
      />
    </div>
  );
};
