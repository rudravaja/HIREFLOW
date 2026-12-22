import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';

export const ProfilePage = () => {
  const { user, refreshUser } = useAuth();

  const profileForm = useForm({
    defaultValues: {
      name: user?.name || '',
      designation: user?.designation || '',
    },
  });

  const passwordForm = useForm();

  const updateProfileMutation = useMutation({
    mutationFn: (values) => api.patch('/auth/profile', values),
    onSuccess: async () => {
      await refreshUser();
      toast.success('Profile updated');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const changePasswordMutation = useMutation({
    mutationFn: (values) => api.patch('/auth/change-password', values),
    onSuccess: () => {
      toast.success('Password changed');
      passwordForm.reset();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        subtitle="Manage your account details and password"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Profile' }]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form
          onSubmit={profileForm.handleSubmit((v) => updateProfileMutation.mutate(v))}
          className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Profile Details
          </h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Full Name
            </label>
            <input
              {...profileForm.register('name', { required: true })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Designation
            </label>
            <input
              {...profileForm.register('designation')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={updateProfileMutation.isPending}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Save Profile
          </button>
        </form>

        <form
          onSubmit={passwordForm.handleSubmit((v) => changePasswordMutation.mutate(v))}
          className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Change Password
          </h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Current Password
            </label>
            <input
              type="password"
              {...passwordForm.register('currentPassword', { required: true })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              New Password (min 8 chars)
            </label>
            <input
              type="password"
              {...passwordForm.register('newPassword', { required: true, minLength: 8 })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={changePasswordMutation.isPending}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Update Password
          </button>
        </form>
      </div>
    </div>
  );
};
