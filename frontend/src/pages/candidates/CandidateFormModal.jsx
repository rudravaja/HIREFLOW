import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { UploadCloud } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { FormModal } from '../../components/common/FormModal';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';
import { Select } from '../../components/common/Select';

const candidateSchema = z.object({
  fullName: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  phone: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'Phone number must be exactly 10 digits'),
  alternatePhone: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^\d{10}$/.test(v), 'Alternate phone must be exactly 10 digits'),
  gender: z.string().optional(),
  location: z.string().optional(),
  linkedinUrl: z.string().optional(),
  portfolioUrl: z.string().optional(),
  departmentId: z.string().min(1, 'Department is required'),
  jobId: z.string().min(1, 'Job position is required'),
  experienceLevel: z.enum(['Fresher', 'Junior', 'Mid-Level', 'Senior', 'Lead']),
  skills: z.string().optional(),
  education: z.string().optional(),
  coverNote: z.string().optional(),
  assignedRecruiterId: z.string().optional(),
  appliedAt: z.string().optional(),
  notes: z.string().optional(),
  sendWelcomeEmail: z.boolean().optional(),
});

export const CandidateFormModal = ({ open, onClose, candidate = null }) => {
  const queryClient = useQueryClient();
  const [resumeFile, setResumeFile] = useState(null);
  const [fileError, setFileError] = useState('');

  const { data: departments } = useQuery({
    queryKey: ['departments-active'],
    queryFn: async () => (await api.get('/departments?isActive=true')).data.data,
    enabled: open,
  });

  const { data: jobsRes } = useQuery({
    queryKey: ['jobs-open'],
    queryFn: async () => (await api.get('/jobs?status=open&limit=100')).data.data,
    enabled: open,
  });

  const { data: recruiters } = useQuery({
    queryKey: ['assignable-recruiters'],
    queryFn: async () => (await api.get('/users/assignable?role=admin,recruiter')).data.data,
    enabled: open,
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(candidateSchema),
    defaultValues: {
      experienceLevel: 'Fresher',
      appliedAt: new Date().toISOString().split('T')[0],
    },
  });

  const selectedJobId = watch('jobId');

  useEffect(() => {
    if (selectedJobId && jobsRes && !candidate) {
      const job = jobsRes.find((j) => j._id === selectedJobId);
      if (job?.departmentId?._id) {
        setValue('departmentId', job.departmentId._id);
      }
    }
  }, [selectedJobId, jobsRes, candidate, setValue]);

  useEffect(() => {
    if (open) {
      setResumeFile(null);
      setFileError('');
      if (candidate) {
        reset({
          fullName: candidate.fullName || '',
          email: candidate.email || '',
          phone: candidate.phone || '',
          alternatePhone: candidate.alternatePhone || '',
          gender: candidate.gender || '',
          location: candidate.location || '',
          linkedinUrl: candidate.linkedinUrl || '',
          portfolioUrl: candidate.portfolioUrl || '',
          departmentId: candidate.departmentId?._id || candidate.departmentId || '',
          jobId: candidate.jobId?._id || candidate.jobId || '',
          experienceLevel: candidate.experienceLevel || 'Fresher',
          skills: (candidate.skills || []).join(', '),
          education: candidate.education || '',
          coverNote: candidate.coverNote || '',
          assignedRecruiterId:
            candidate.assignedRecruiterId?._id || candidate.assignedRecruiterId || '',
          appliedAt: candidate.appliedAt
            ? new Date(candidate.appliedAt).toISOString().split('T')[0]
            : new Date().toISOString().split('T')[0],
          notes: candidate.notes || '',
        });
      } else {
        reset({
          fullName: '',
          email: '',
          phone: '',
          alternatePhone: '',
          gender: '',
          location: '',
          linkedinUrl: '',
          portfolioUrl: '',
          departmentId: '',
          jobId: '',
          experienceLevel: 'Fresher',
          skills: '',
          education: '',
          coverNote: '',
          assignedRecruiterId: '',
          appliedAt: new Date().toISOString().split('T')[0],
          notes: '',
          sendWelcomeEmail: false,
        });
      }
    }
  }, [open, candidate, reset]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setFileError('');
    if (!file) {
      setResumeFile(null);
      return;
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setFileError('Only PDF files are allowed');
      setResumeFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFileError('Resume file must be 5 MB or smaller');
      setResumeFile(null);
      return;
    }
    setResumeFile(file);
  };

  const mutation = useMutation({
    mutationFn: async (values) => {
      const formData = new FormData();
      Object.entries(values).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
          formData.append(k, v);
        }
      });
      if (resumeFile) {
        formData.append('resume', resumeFile);
      }

      if (candidate) {
        return (
          await api.patch(`/candidates/${candidate._id}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          })
        ).data;
      }
      return (
        await api.post('/candidates', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      ).data;
    },
    onSuccess: () => {
      toast.success(candidate ? 'Candidate updated' : 'Candidate added');
      queryClient.invalidateQueries({ queryKey: ['candidates'] });
      if (candidate) {
        queryClient.invalidateQueries({ queryKey: ['candidate-detail', candidate._id] });
      }
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={candidate ? `Edit Candidate — ${candidate.fullName}` : 'Add New Candidate'}
      subtitle="Manual entry by Admin or Recruiter (PDF resume max 5 MB)"
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Full Name *
            </label>
            <input
              {...register('fullName')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
            {errors.fullName && (
              <p className="mt-1 text-xs text-rose-500">{errors.fullName.message}</p>
            )}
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
              Phone *
            </label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              {...register('phone')}
              onInput={(e) => {
                e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
              }}
              placeholder="10-digit mobile number"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
            {errors.phone && <p className="mt-1 text-xs text-rose-500">{errors.phone.message}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Alternate Phone
            </label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              {...register('alternatePhone')}
              onInput={(e) => {
                e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
              }}
              placeholder="10-digit mobile number"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
            {errors.alternatePhone && (
              <p className="mt-1 text-xs text-rose-500">{errors.alternatePhone.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Applied Job Position *
            </label>
            <Select
              value={watch('jobId') || ''}
              onChange={(v) => setValue('jobId', v, { shouldValidate: true, shouldDirty: true })}
              placeholder="Select open job"
              options={[
                { value: '', label: 'Select open job' },
                ...(jobsRes || []).map((j) => ({
                  value: j._id,
                  label: `${j.title} (${j.employmentType})`,
                })),
              ]}
            />
            {errors.jobId && <p className="mt-1 text-xs text-rose-500">{errors.jobId.message}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Department *
            </label>
            <Select
              value={watch('departmentId') || ''}
              onChange={(v) => setValue('departmentId', v, { shouldValidate: true, shouldDirty: true })}
              placeholder="Select department"
              options={[
                { value: '', label: 'Select department' },
                ...(departments || []).map((d) => ({ value: d._id, label: d.name })),
              ]}
            />
            {errors.departmentId && (
              <p className="mt-1 text-xs text-rose-500">{errors.departmentId.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Experience Level
            </label>
            <Select
              value={watch('experienceLevel') || 'Fresher'}
              onChange={(v) => setValue('experienceLevel', v, { shouldValidate: true, shouldDirty: true })}
              options={['Fresher', 'Junior', 'Mid-Level', 'Senior', 'Lead']}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Assigned Recruiter
            </label>
            <Select
              value={watch('assignedRecruiterId') || ''}
              onChange={(v) => setValue('assignedRecruiterId', v, { shouldValidate: true, shouldDirty: true })}
              placeholder="Auto-assign to me"
              options={[
                { value: '', label: 'Auto-assign to me' },
                ...(recruiters || []).map((r) => ({
                  value: r._id,
                  label: `${r.name} (${r.role})`,
                })),
              ]}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Location
            </label>
            <input
              {...register('location')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Application Date
            </label>
            <DatePicker
              value={watch('appliedAt') || ''}
              onChange={(v) => setValue('appliedAt', v, { shouldValidate: true, shouldDirty: true })}
              minDate={getTodayYMD()}
              placeholder="Select application date"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              LinkedIn URL
            </label>
            <input
              placeholder="https://linkedin.com/in/..."
              {...register('linkedinUrl')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Portfolio URL
            </label>
            <input
              placeholder="https://..."
              {...register('portfolioUrl')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Education
            </label>
            <input
              placeholder="e.g. B.Tech Computer Science"
              {...register('education')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Skills (comma separated)
            </label>
            <input
              placeholder="React, Node.js, MongoDB"
              {...register('skills')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Resume (PDF only, max 5 MB)
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:border-[#818CF8]/60 dark:hover:bg-[#121215]">
            <UploadCloud className="h-4 w-4 text-indigo-600" />
            <span>
              {resumeFile
                ? resumeFile.name
                : candidate?.resumeOriginalName
                  ? `Current: ${candidate.resumeOriginalName} (click to replace)`
                  : 'Click to upload PDF resume'}
            </span>
            <input type="file" accept="application/pdf,.pdf" onChange={handleFileChange} className="hidden" />
          </label>
          {fileError && <p className="mt-1 text-xs text-rose-500">{fileError}</p>}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Notes
          </label>
          <textarea
            rows={2}
            {...register('notes')}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
          />
        </div>

        {!candidate && (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]">
            <input
              type="checkbox"
              {...register('sendWelcomeEmail')}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Send Welcome Email to Candidate</span>
          </label>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {mutation.isPending ? 'Saving...' : candidate ? 'Update Candidate' : 'Add Candidate'}
          </button>
        </div>
      </form>
    </FormModal>
  );
};
