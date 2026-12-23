import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Play, CheckCircle2, AlertCircle } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';

export const SettingsPage = () => {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get('/settings')).data.data,
  });

  const { register, handleSubmit, reset } = useForm();

  useEffect(() => {
    if (data?.settings) {
      reset(data.settings);
    }
  }, [data, reset]);

  const updateMutation = useMutation({
    mutationFn: (values) => api.patch('/settings', values),
    onSuccess: () => {
      toast.success('System settings saved');
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const automationMutation = useMutation({
    mutationFn: () => api.post('/notifications/run-automation'),
    onSuccess: (res) => {
      const d = res.data.data;
      toast.success(
        `Automation check done: ${d.endingInternshipsCount} ending internships, ${d.upcomingInterviewsCount} upcoming interviews.`
      );
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Settings"
        subtitle="Configure organization defaults, automation thresholds, and view integration status"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Settings' }]}
        actions={
          <button
            type="button"
            onClick={() => automationMutation.mutate()}
            disabled={automationMutation.isPending}
            className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 dark:border-[#818CF8]/30 dark:bg-[#818CF8]/15 dark:text-[#818CF8] dark:hover:bg-[#818CF8]/25"
          >
            <Play className="h-4 w-4" /> Run Automation Checks Now
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit((v) => updateMutation.mutate(v))}
          className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none lg:col-span-2"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
            General &amp; Automation Settings
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Company Name
              </label>
              <input
                {...register('companyName')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Company HR Email
              </label>
              <input
                {...register('companyEmail')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Internship Alert Days Before End
              </label>
              <input
                type="number"
                {...register('internshipAlertDaysBeforeEnd', { valueAsNumber: true })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Default Currency
              </label>
              <input
                {...register('defaultCurrency')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]">
            <input
              type="checkbox"
              {...register('enableEmailNotifications')}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Enable Automated Email Notifications (SMTP)</span>
          </label>

          <div className="pt-2">
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              {updateMutation.isPending ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>

        <div className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Environment Integrations
          </h2>
          <div className="space-y-3 text-xs">
            <div className="flex items-start gap-2.5 rounded-lg border border-slate-100 p-3 dark:border-[#27272A] dark:bg-[#18181B]/60">
              {data?.integrations?.cloudinaryConfigured ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-[#34D399]" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500 dark:text-[#FBBF24]" />
              )}
              <div>
                <p className="font-semibold text-slate-800 dark:text-[#F1F5F9]">
                  Cloudinary Storage
                </p>
                <p className="text-slate-500 dark:text-[#A1A1AA]">
                  {data?.integrations?.cloudinaryConfigured
                    ? 'Connected'
                    : 'Using local /uploads fallback (set CLOUDINARY_* env vars for cloud storage)'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-lg border border-slate-100 p-3 dark:border-[#27272A] dark:bg-[#18181B]/60">
              {data?.integrations?.emailConfigured ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-[#34D399]" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500 dark:text-[#FBBF24]" />
              )}
              <div>
                <p className="font-semibold text-slate-800 dark:text-[#F1F5F9]">
                  SMTP Email Delivery
                </p>
                <p className="text-slate-500 dark:text-[#A1A1AA]">
                  {data?.integrations?.emailConfigured
                    ? 'Connected'
                    : 'Not configured (set SMTP_HOST, SMTP_USER, SMTP_PASS to enable email notifications)'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
