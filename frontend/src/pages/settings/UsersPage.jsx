import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Plus, Edit2, Trash2, Eye, EyeOff } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DataTable } from '../../components/common/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FormModal } from '../../components/common/FormModal';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { Select } from '../../components/common/Select';

const userSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  email: z.string().email('Valid email is required'),
  password: z.string().optional(),
  role: z.enum(['admin', 'recruiter', 'interviewer']),
  designation: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const UsersPage = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [page, setPage] = useState(1);

  const isEditingSelf = Boolean(editingUser && String(editingUser._id) === String(user?._id));

  const { data: usersRes, isLoading } = useQuery({
    queryKey: ['users', { page }],
    queryFn: async () => (await api.get(`/users?page=${page}&limit=20`)).data,
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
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
          payload.role = values.role;
          payload.isActive = values.isActive;
        }
        if (values.password) payload.password = values.password;
        return (await api.patch(`/users/${editingUser._id}`, payload)).data;
      }
      return (await api.post('/users', values)).data;
    },
    onSuccess: () => {
      toast.success(editingUser ? 'User updated' : 'User created');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-interviewers'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-recruiters'] });
      setModalOpen(false);
      setEditingUser(null);
      reset();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/users/${id}`),
    onSuccess: () => {
      toast.success('User deleted');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-interviewers'] });
      queryClient.invalidateQueries({ queryKey: ['assignable-recruiters'] });
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const columns = [
    {
      key: 'name',
      label: 'Name',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{row.name}</p>
          <p className="text-xs text-slate-400">{row.email}</p>
        </div>
      ),
    },
    { key: 'role', label: 'Role', render: (row) => <StatusBadge status={row.role} /> },
    { key: 'designation', label: 'Designation', render: (row) => row.designation || '—' },
    {
      key: 'isActive',
      label: 'Status',
      render: (row) => <StatusBadge status={row.isActive ? 'Active' : 'Inactive'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        const isSelf = String(row._id) === String(user?._id);
        return (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setEditingUser(row);
                reset({
                  name: row.name,
                  email: row.email,
                  password: '',
                  role: row.role,
                  designation: row.designation || '',
                  isActive: row.isActive,
                });
                setModalOpen(true);
              }}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
              title="Edit User"
            >
              <Edit2 className="h-4 w-4" />
            </button>
            {!isSelf && (
              <button
                type="button"
                onClick={() => setDeleteTarget(row)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
                title="Delete User"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        subtitle="Manage Admin, Recruiter, and Interviewer accounts & RBAC permissions"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Users' }]}
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingUser(null);
              reset({ name: '', email: '', password: '', role: 'recruiter', designation: '', isActive: true });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> Add User
          </button>
        }
      />

      <DataTable
        columns={columns}
        data={usersRes?.data || []}
        loading={isLoading}
        pagination={usersRes?.meta}
        onPageChange={setPage}
      />

      <FormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? 'Edit User' : 'Create User'}
      >
        <form onSubmit={handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Full Name *
              </label>
              <input
                {...register('name')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
              {errors.name && <p className="mt-1 text-xs text-rose-500">{errors.name.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Email *
              </label>
              <input
                type="email"
                {...register('email')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
              {errors.email && <p className="mt-1 text-xs text-rose-500">{errors.email.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Role *
              </label>
              <Select
                disabled={isEditingSelf}
                value={watch('role') || 'recruiter'}
                onChange={(v) => setValue('role', v, { shouldValidate: true, shouldDirty: true })}
                options={[
                  { value: 'admin', label: 'Admin (HR)' },
                  { value: 'recruiter', label: 'Recruiter' },
                  { value: 'interviewer', label: 'Interviewer' },
                ]}
              />
              {isEditingSelf && (
                <p className="mt-1 text-[11px] text-amber-500">
                  You cannot change your own Admin role.
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Designation
              </label>
              <input
                {...register('designation')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {editingUser ? 'New Password (optional)' : 'Password * (min 8 chars)'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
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
            </div>
            {editingUser && (
              <div className="flex items-center gap-2 pt-5">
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

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteMutation.mutate(deleteTarget._id)}
        loading={deleteMutation.isPending}
        title="Delete User Account"
        message={`Permanently delete ${deleteTarget?.name} (${deleteTarget?.email})? This action will be recorded in Activity Logs.`}
        confirmText="Delete User"
      />
    </div>
  );
};
