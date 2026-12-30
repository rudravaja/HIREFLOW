import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Camera, Eye, EyeOff } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { validatePassword } from '../../utils/passwordPolicy';
import { PasswordRulesChecklist } from '../../components/common/PasswordRulesChecklist';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { UserAvatar } from '../../components/common/UserAvatar';
import { StatusBadge } from '../../components/common/StatusBadge';

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : '';

const ReadOnlyField = ({ label, value }) => {
  if (!value) return null;
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
        {label}
      </label>
      <input
        type="text"
        value={value}
        readOnly
        disabled
        className="w-full cursor-not-allowed rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:border-[#27272A] dark:bg-[#141418] dark:text-[#A1A1AA]"
      />
    </div>
  );
};

const compressAvatar = (file, maxDim = 512, quality = 0.85) =>
  new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'avatar';
          resolve(new File([blob], `${baseName}.webp`, { type: 'image/webp' }));
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });

export const ProfilePage = () => {
  const { user, refreshUser } = useAuth();
  const [avatarFile, setAvatarFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const dashboardPath =
    user?.role === 'intern'
      ? '/intern-management/intern/dashboard'
      : user?.role === 'mentor'
      ? '/intern-management/mentor/dashboard'
      : user?.role === 'guide'
      ? '/intern-management/guide/dashboard'
      : '/';

  const isIntern = user?.role === 'intern';
  const isMentorOrGuide = user?.role === 'mentor' || user?.role === 'guide';
  const roleProfile = user?.roleProfile || {};

  const profileForm = useForm({
    defaultValues: {
      name: user?.name || '',
      designation: user?.designation || '',
    },
  });

  useEffect(() => {
    if (user) {
      profileForm.reset({
        name: user.name || '',
        designation: user.designation || '',
      });
    }
  }, [user, profileForm]);

  const passwordForm = useForm();

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      toast.error('Please select a PNG, JPG, or WEBP image');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Profile picture must be 2 MB or smaller');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    // Show instant preview immediately, compress in parallel for ultra-fast upload
    setPreviewUrl(URL.createObjectURL(file));
    setAvatarFile(file);
    const optimized = await compressAvatar(file);
    setAvatarFile(optimized);
  };

  const updateProfileMutation = useMutation({
    mutationFn: async (values) => {
      const formData = new FormData();
      if (values.name) formData.append('name', values.name);
      if (!isIntern && values.designation !== undefined) {
        formData.append('designation', values.designation);
      }
      if (avatarFile) formData.append('avatar', avatarFile);

      return api.patch('/auth/profile', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: () => {
      toast.success('Profile updated');
      setAvatarFile(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl('');
      }
      // Refresh user session in the background so UI updates without blocking
      void refreshUser();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const changePasswordMutation = useMutation({
    mutationFn: (values) =>
      api.patch('/auth/change-password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      }),
    onSuccess: () => {
      toast.success('Password updated successfully');
      passwordForm.reset();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const assignedInternsText =
    Array.isArray(roleProfile.assignedInterns) && roleProfile.assignedInterns.length > 0
      ? roleProfile.assignedInterns
          .map((i) => `${i.name}${i.internCode ? ` (${i.internCode})` : ''}`)
          .join(', ')
      : '';

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        subtitle="Manage your profile picture, account details, and password"
        breadcrumbs={[{ label: 'Dashboard', to: dashboardPath }, { label: 'Profile' }]}
      />

      <div className={isIntern ? 'max-w-2xl' : 'grid grid-cols-1 gap-6 lg:grid-cols-2'}>
        <form
          onSubmit={profileForm.handleSubmit((v) => updateProfileMutation.mutate(v))}
          className="space-y-5 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Profile Details
            </h2>
            <StatusBadge status={user?.role} />
          </div>

          <div className="flex items-center gap-4">
            <div className="relative">
              <UserAvatar user={user} previewUrl={previewUrl} size="xl" />
              <label
                htmlFor="avatar-upload"
                className="absolute bottom-0 right-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-indigo-600 text-white shadow-md transition hover:bg-indigo-700 dark:border-[#121215]"
                title="Change profile picture"
              >
                <Camera className="h-3.5 w-3.5" />
                <input
                  id="avatar-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </label>
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{user?.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
              <label
                htmlFor="avatar-upload"
                className="mt-1.5 inline-block cursor-pointer text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                {avatarFile ? `Selected: ${avatarFile.name}` : 'Upload new photo (PNG, JPG, WEBP · max 2 MB)'}
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Full Name
            </label>
            <input
              {...profileForm.register('name', {
                required: 'Full name is required',
                minLength: { value: 2, message: 'Full name must be at least 2 characters' },
                pattern: {
                  value: /^[A-Za-z\s]+$/,
                  message: 'Only alphabets and spaces are allowed',
                },
                onChange: (e) => {
                  const cleaned = e.target.value.replace(/[^A-Za-z\s]/g, '');
                  if (cleaned !== e.target.value) {
                    e.target.value = cleaned;
                  }
                },
              })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
            {profileForm.formState.errors.name && (
              <p className="mt-1 text-xs text-rose-500">
                {profileForm.formState.errors.name.message}
              </p>
            )}
          </div>

          {(isIntern || isMentorOrGuide) && (
            <ReadOnlyField label="Email Address" value={user?.email} />
          )}

          {!isIntern && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Designation
              </label>
              <input
                {...profileForm.register('designation')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
          )}

          {isIntern && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ReadOnlyField label="Department" value={roleProfile.department} />
              <ReadOnlyField label="Internship Designation" value={roleProfile.internshipDesignation} />
              <ReadOnlyField label="Assigned Mentor" value={roleProfile.assignedMentor} />
              <ReadOnlyField label="Internship Start Date" value={formatDate(roleProfile.startDate)} />
              <ReadOnlyField label="Internship End Date" value={formatDate(roleProfile.endDate)} />
            </div>
          )}

          {isMentorOrGuide && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ReadOnlyField
                label={user?.role === 'guide' ? 'Guide ID' : 'Employee ID'}
                value={roleProfile.employeeCode}
              />
              <ReadOnlyField label="Department" value={roleProfile.department} />
              {assignedInternsText && (
                <div className="sm:col-span-2">
                  <ReadOnlyField
                    label={`Assigned Interns (${roleProfile.assignedInterns.length})`}
                    value={assignedInternsText}
                  />
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={updateProfileMutation.isPending}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {updateProfileMutation.isPending ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        {!isIntern && (
          <form
            onSubmit={passwordForm.handleSubmit((v) => changePasswordMutation.mutate(v))}
            className="h-fit space-y-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Change Password
            </h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Current Password
              </label>
              <div className="relative">
                <input
                  type={showCurrentPassword ? 'text' : 'password'}
                  {...passwordForm.register('currentPassword', { required: 'Current password is required' })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-10 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                >
                  {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                New Password (min 8 chars)
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  {...passwordForm.register('newPassword', {
                    required: 'New password is required',
                    validate: (v) => validatePassword(v) || true,
                  })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-10 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {passwordForm.formState.errors.newPassword && (
                <p className="mt-1 text-xs text-rose-500">
                  {passwordForm.formState.errors.newPassword.message}
                </p>
              )}
              <PasswordRulesChecklist password={passwordForm.watch('newPassword') || ''} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  {...passwordForm.register('confirmPassword', {
                    required: 'Please confirm your new password',
                    validate: (v) =>
                      v === passwordForm.getValues('newPassword') || 'Passwords do not match',
                  })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-10 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {passwordForm.formState.errors.confirmPassword && (
                <p className="mt-1 text-xs text-rose-500">
                  {passwordForm.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={
                changePasswordMutation.isPending ||
                Boolean(validatePassword(passwordForm.watch('newPassword') || '')) ||
                (passwordForm.watch('confirmPassword') || '') !==
                  (passwordForm.watch('newPassword') || '')
              }
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {changePasswordMutation.isPending ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
