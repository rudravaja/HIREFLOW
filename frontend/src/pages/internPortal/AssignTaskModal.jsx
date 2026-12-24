import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { UploadCloud, X } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { FormModal } from '../../components/common/FormModal';
import { Select } from '../../components/common/Select';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';

const taskSchema = z.object({
  title: z.string().min(2, 'Task title is required'),
  description: z.string().min(3, 'Task description is required'),
  instructions: z.string().optional(),
  expectedDeliverables: z.string().optional(),
  category: z.string().optional(),
  priority: z.enum(['Low', 'Medium', 'High', 'Urgent']),
  startDate: z.string().min(1, 'Start date is required'),
  dueDate: z.string().min(1, 'Due date is required'),
  estimatedHours: z.coerce.number().min(0.5).optional(),
  recurrence: z.enum(['None', 'Daily', 'Weekly']),
  referenceLinks: z.string().optional(),
});

export const AssignTaskModal = ({ open, onClose, internships = [], onSuccess }) => {
  const [selectedInternIds, setSelectedInternIds] = useState([]);
  const [files, setFiles] = useState([]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      priority: 'Medium',
      category: 'Development',
      recurrence: 'None',
      estimatedHours: 4,
      startDate: getTodayYMD(),
      dueDate: getTodayYMD(),
    },
  });

  const toggleIntern = (id) => {
    setSelectedInternIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const mutation = useMutation({
    mutationFn: async (values) => {
      if (selectedInternIds.length === 0) {
        throw new Error('Select at least one intern');
      }
      const fd = new FormData();
      Object.entries(values).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') fd.append(k, v);
      });
      fd.append('internshipIds', selectedInternIds.join(','));
      files.forEach((f) => fd.append('attachments', f));
      return (
        await api.post('/intern-portal/tasks', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      ).data;
    },
    onSuccess: (res) => {
      toast.success(res.message || 'Task assigned successfully');
      setSelectedInternIds([]);
      setFiles([]);
      reset();
      onSuccess?.();
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err, err.message)),
  });

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title="Assign New Intern Task"
      subtitle="Assign to one or multiple interns with clear deliverables and deadlines"
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Select Intern(s) *
          </label>
          <div className="flex flex-wrap gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-[#27272A] dark:bg-[#18181B]">
            {internships.length === 0 ? (
              <span className="text-xs text-slate-400">No active interns available.</span>
            ) : (
              internships.map((i) => {
                const active = selectedInternIds.includes(i._id);
                return (
                  <button
                    key={i._id}
                    type="button"
                    onClick={() => toggleIntern(i._id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-indigo-600 text-white dark:bg-[#818CF8] dark:text-[#09090B]'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#121215] dark:text-[#A1A1AA] dark:hover:bg-[#27272A]'
                    }`}
                  >
                    {i.candidateId?.fullName || i.internUserId?.name} ({i.departmentId?.code || i.departmentId?.name})
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Task Title *
            </label>
            <input
              {...register('title')}
              placeholder="Build REST API for Candidate Filtering"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
            />
            {errors.title && <p className="mt-1 text-xs text-rose-500">{errors.title.message}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Category
            </label>
            <input
              {...register('category')}
              placeholder="Development / SEO / UI Design"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Priority *
            </label>
            <Select
              value={watch('priority') || 'Medium'}
              onChange={(v) => setValue('priority', v, { shouldValidate: true })}
              options={['Low', 'Medium', 'High', 'Urgent']}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Start Date *
            </label>
            <DatePicker
              value={watch('startDate') || ''}
              minDate={getTodayYMD()}
              onChange={(v) => setValue('startDate', v, { shouldValidate: true })}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Due Date *
            </label>
            <DatePicker
              value={watch('dueDate') || ''}
              minDate={watch('startDate') || getTodayYMD()}
              onChange={(v) => setValue('dueDate', v, { shouldValidate: true })}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Estimated Hours
            </label>
            <input
              type="number"
              step="0.5"
              {...register('estimatedHours')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Recurrence
            </label>
            <Select
              value={watch('recurrence') || 'None'}
              onChange={(v) => setValue('recurrence', v, { shouldValidate: true })}
              options={['None', 'Daily', 'Weekly']}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Task Description *
          </label>
          <textarea
            rows={2}
            {...register('description')}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
          />
          {errors.description && (
            <p className="mt-1 text-xs text-rose-500">{errors.description.message}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Task Instructions
            </label>
            <textarea
              rows={2}
              {...register('instructions')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Expected Deliverables
            </label>
            <textarea
              rows={2}
              {...register('expectedDeliverables')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Reference Links (comma separated URLs)
          </label>
          <input
            {...register('referenceLinks')}
            placeholder="https://docs.example.com, https://figma.com/file/..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Reference Attachments (up to 5 files)
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
            <UploadCloud className="h-4 w-4 text-indigo-600 dark:text-[#818CF8]" />
            <span>Click to attach reference documents or screenshots</span>
            <input
              type="file"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 5))}
              className="hidden"
            />
          </label>
          {files.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {files.map((f, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs dark:bg-[#18181B]"
                >
                  {f.name}
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {mutation.isPending ? 'Assigning...' : 'Assign Task'}
          </button>
        </div>
      </form>
    </FormModal>
  );
};
