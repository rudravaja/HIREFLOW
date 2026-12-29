import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Plus, Edit2, Archive, Lock, RotateCcw, Users } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DataTable } from '../../components/common/DataTable';
import { SearchBar } from '../../components/common/SearchBar';
import { FilterDropdown } from '../../components/common/FilterDropdown';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FormModal } from '../../components/common/FormModal';
import { Select } from '../../components/common/Select';

const jobSchema = z.object({
  title: z.string().min(2, 'Job title is required'),
  departmentId: z.string().min(1, 'Department is required'),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  employmentType: z.enum(['Internship', 'Full-time', 'Part-time', 'Contract']),
  experienceLevel: z.enum(['Fresher', 'Junior', 'Mid-Level', 'Senior', 'Lead']),
  location: z.string().min(1, 'Location is required'),
  openings: z.coerce.number().int().min(1, 'At least 1 opening required'),
  requiredSkillsText: z.string().optional(),
  responsibilitiesText: z.string().optional(),
});

export const JobsPage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [applicantsModal, setApplicantsModal] = useState(null);
  const [applicantsOpen, setApplicantsOpen] = useState(false);

  const { data: deptData } = useQuery({
    queryKey: ['departments-active'],
    queryFn: async () => (await api.get('/departments?isActive=true')).data.data,
    enabled: user?.role !== 'interviewer',
  });

  const { data: jobsRes, isLoading } = useQuery({
    queryKey: ['jobs', { search, statusFilter, deptFilter, page }],
    queryFn: async () => {
      const params = new URLSearchParams({ page, limit: 15 });
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);
      if (deptFilter) params.set('departmentId', deptFilter);
      return (await api.get(`/jobs?${params.toString()}`)).data;
    },
  });

  const { data: jobDetail, isLoading: isDetailLoading, isFetching: isDetailFetching } = useQuery({
    queryKey: ['job-detail', applicantsModal?._id],
    queryFn: async () => (await api.get(`/jobs/${applicantsModal._id}`)).data.data,
    enabled: Boolean(applicantsOpen && applicantsModal?._id),
    staleTime: 0,
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(jobSchema),
    defaultValues: {
      employmentType: 'Full-time',
      experienceLevel: 'Junior',
      location: 'Hybrid',
      openings: 1,
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        title: values.title,
        departmentId: values.departmentId,
        description: values.description,
        employmentType: values.employmentType,
        experienceLevel: values.experienceLevel,
        location: values.location,
        openings: values.openings,
        requiredSkills: values.requiredSkillsText
          ? values.requiredSkillsText.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        responsibilities: values.responsibilitiesText
          ? values.responsibilitiesText.split('\n').map((s) => s.trim()).filter(Boolean)
          : [],
      };
      if (editingJob) {
        return (await api.patch(`/jobs/${editingJob._id}`, payload)).data;
      }
      return (await api.post('/jobs', payload)).data;
    },
    onSuccess: () => {
      toast.success(editingJob ? 'Job updated' : 'Job created');
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      setModalOpen(false);
      setEditingJob(null);
      reset();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => api.patch(`/jobs/${id}`, { status }),
    onSuccess: () => {
      toast.success('Job status updated');
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const openCreate = () => {
    setEditingJob(null);
    reset({
      title: '',
      departmentId: '',
      description: '',
      employmentType: 'Full-time',
      experienceLevel: 'Junior',
      location: 'Hybrid',
      openings: 1,
      requiredSkillsText: '',
      responsibilitiesText: '',
    });
    setModalOpen(true);
  };

  const openEdit = (job) => {
    setEditingJob(job);
    reset({
      title: job.title,
      departmentId: job.departmentId?._id || '',
      description: job.description,
      employmentType: job.employmentType,
      experienceLevel: job.experienceLevel,
      location: job.location,
      openings: job.openings,
      requiredSkillsText: (job.requiredSkills || []).join(', '),
      responsibilitiesText: (job.responsibilities || []).join('\n'),
    });
    setModalOpen(true);
  };

  const columns = [
    {
      key: 'title',
      label: 'Job Title',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-[#F1F5F9]">{row.title}</p>
          <p className="text-xs text-slate-400 dark:text-[#71717A]">
            {row.location} · {row.experienceLevel}
          </p>
        </div>
      ),
    },
    {
      key: 'department',
      label: 'Department',
      render: (row) => row.departmentId?.name || '—',
    },
    {
      key: 'employmentType',
      label: 'Type',
      render: (row) => <StatusBadge status={row.employmentType} />,
    },
    {
      key: 'openings',
      label: 'Openings',
    },
    {
      key: 'applicantCount',
      label: 'Applicants',
      render: (row) => (
        <button
          type="button"
          onMouseEnter={() => {
            queryClient.prefetchQuery({
              queryKey: ['job-detail', row._id],
              queryFn: async () => (await api.get(`/jobs/${row._id}`)).data.data,
              staleTime: 0,
            });
          }}
          onClick={() => {
            setApplicantsModal(row);
            setApplicantsOpen(true);
          }}
          className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:bg-[#818CF8]/15 dark:hover:text-[#818CF8]"
        >
          <Users className="h-3.5 w-3.5" /> {row.applicantCount || 0}
        </button>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    ...(isAdmin
      ? [
          {
            key: 'actions',
            label: 'Actions',
            render: (row) => (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(row)}
                  className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                  title="Edit"
                >
                  <Edit2 className="h-4 w-4" />
                </button>
                {row.status === 'open' ? (
                  <button
                    type="button"
                    onClick={() => statusMutation.mutate({ id: row._id, status: 'closed' })}
                    className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800"
                    title="Close Job"
                  >
                    <Lock className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => statusMutation.mutate({ id: row._id, status: 'open' })}
                    className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-600 dark:hover:bg-slate-800"
                    title="Reopen Job"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
                {row.status !== 'archived' && (
                  <button
                    type="button"
                    onClick={() => statusMutation.mutate({ id: row._id, status: 'archived' })}
                    className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
                    title="Archive Job"
                  >
                    <Archive className="h-4 w-4" />
                  </button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Job Positions"
        subtitle="Manage open requisitions, internships, and hiring capacity"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Jobs' }]}
        actions={
          isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Create Job
            </button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <SearchBar
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search jobs by title or location..."
          className="w-full sm:w-72"
        />
        <FilterDropdown
          value={statusFilter}
          onChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
          allLabel="All Statuses"
          options={[
            { value: 'open', label: 'Open' },
            { value: 'closed', label: 'Closed' },
            { value: 'archived', label: 'Archived' },
          ]}
        />
        {deptData && (
          <FilterDropdown
            value={deptFilter}
            onChange={(v) => {
              setDeptFilter(v);
              setPage(1);
            }}
            allLabel="All Departments"
            options={deptData.map((d) => ({ value: d._id, label: d.name }))}
          />
        )}
      </div>

      <DataTable
        columns={columns}
        data={jobsRes?.data || []}
        loading={isLoading}
        pagination={jobsRes?.meta}
        onPageChange={setPage}
        emptyTitle="No job positions found"
        emptyDescription="Create a job opening to start tracking candidates."
      />

      <FormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingJob ? 'Edit Job Position' : 'Create Job Position'}
      >
        <form onSubmit={handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Job Title <span className="text-rose-500">*</span>
              </label>
              <input
                {...register('title')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
              {errors.title && <p className="mt-1 text-xs text-rose-500">{errors.title.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Department <span className="text-rose-500">*</span>
              </label>
              <Select
                value={watch('departmentId') || ''}
                onChange={(v) => setValue('departmentId', v, { shouldValidate: true, shouldDirty: true })}
                placeholder="Select department"
                options={[
                  { value: '', label: 'Select department' },
                  ...(deptData || []).map((d) => ({ value: d._id, label: d.name })),
                ]}
              />
              {errors.departmentId && (
                <p className="mt-1 text-xs text-rose-500">{errors.departmentId.message}</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Employment Type <span className="text-rose-500">*</span>
              </label>
              <Select
                value={watch('employmentType') || 'Full-time'}
                onChange={(v) => setValue('employmentType', v, { shouldValidate: true, shouldDirty: true })}
                options={['Full-time', 'Internship', 'Part-time', 'Contract']}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Experience Level
              </label>
              <Select
                value={watch('experienceLevel') || 'Junior'}
                onChange={(v) => setValue('experienceLevel', v, { shouldValidate: true, shouldDirty: true })}
                options={['Fresher', 'Junior', 'Mid-Level', 'Senior', 'Lead']}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Location <span className="text-rose-500">*</span>
              </label>
              <Select
                value={watch('location') || 'Hybrid'}
                onChange={(v) => setValue('location', v, { shouldValidate: true, shouldDirty: true })}
                options={['Hybrid', 'Onsite', 'Remote']}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Openings <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                {...register('openings')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Required Skills (comma separated)
            </label>
            <input
              {...register('requiredSkillsText')}
              placeholder="React, Node.js, MongoDB"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              {...register('description')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
            {errors.description && (
              <p className="mt-1 text-xs text-rose-500">{errors.description.message}</p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saveMutation.isPending ? 'Saving...' : editingJob ? 'Update Job' : 'Create Job'}
            </button>
          </div>
        </form>
      </FormModal>

      <FormModal
        open={applicantsOpen}
        onClose={() => setApplicantsOpen(false)}
        title={`Applicants — ${applicantsModal?.title || ''}`}
      >
        <div className="min-h-[140px]">
          {isDetailLoading || (isDetailFetching && !jobDetail) ? (
            <div className="space-y-3 py-2">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-[#18181B]"
                />
              ))}
            </div>
          ) : !jobDetail?.candidates?.length ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No candidates have applied to this job yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#27272A]">
              {jobDetail.candidates.map((c) => (
                <div key={c._id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                      {c.fullName} <span className="text-xs text-slate-400 dark:text-[#71717A]">({c.candidateCode})</span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">{c.email}</p>
                  </div>
                  <StatusBadge status={c.stage} />
                </div>
              ))}
            </div>
          )}
        </div>
      </FormModal>
    </div>
  );
};
