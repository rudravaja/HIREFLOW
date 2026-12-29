import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Plus, Edit2, Building2, Eye, PowerOff, Power } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FormModal } from '../../components/common/FormModal';
import { Select } from '../../components/common/Select';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';

const deptSchema = z.object({
  name: z.string().min(2, 'Department name is required'),
  code: z.string().min(2, 'Department code is required').max(20),
  description: z.string().optional(),
  departmentHeadId: z.string().optional(),
});

export const DepartmentsPage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [detailDeptId, setDetailDeptId] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);

  const { data: departments = [], isLoading } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => (await api.get('/departments')).data.data,
  });

  const { data: assignableUsers = [] } = useQuery({
    queryKey: ['assignable-heads'],
    queryFn: async () => (await api.get('/users/assignable')).data.data,
    enabled: isAdmin,
  });

  const { data: deptDetail } = useQuery({
    queryKey: ['department-detail', detailDeptId],
    queryFn: async () => (await api.get(`/departments/${detailDeptId}`)).data.data,
    enabled: Boolean(detailDeptId),
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(deptSchema) });

  const saveMutation = useMutation({
    mutationFn: async (values) => {
      if (editingDept) {
        return (await api.patch(`/departments/${editingDept._id}`, values)).data;
      }
      return (await api.post('/departments', values)).data;
    },
    onSuccess: () => {
      toast.success(editingDept ? 'Department updated' : 'Department created');
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      setModalOpen(false);
      setEditingDept(null);
      reset();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deactivateMutation = useMutation({
    mutationFn: (id) => api.delete(`/departments/${id}`),
    onSuccess: (res) => {
      toast.success(res.data.message);
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['departments-active'] });
      setDeactivateTarget(null);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const activateMutation = useMutation({
    mutationFn: (id) => api.patch(`/departments/${id}`, { isActive: true }),
    onSuccess: () => {
      toast.success('Department activated');
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['departments-active'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Departments"
        subtitle="Dynamically manage company departments, leads, and workforce distribution"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Departments' }]}
        actions={
          isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingDept(null);
                reset({ name: '', code: '', description: '', departmentHeadId: '' });
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Add Department
            </button>
          )
        }
      />

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : !departments.length ? (
        <EmptyState
          icon={Building2}
          title="No departments yet"
          description="Create your first department to organize jobs, interns, and employees."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {departments.map((dept) => (
            <div
              key={dept._id}
              className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-indigo-300 dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none dark:hover:border-[#818CF8]/50"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-600 dark:bg-[#818CF8]/15 dark:text-[#818CF8]">
                      {dept.code}
                    </span>
                    <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                      {dept.name}
                    </h3>
                  </div>
                  <StatusBadge status={dept.isActive ? 'Active' : 'Inactive'} />
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-[#A1A1AA]">
                  {dept.description || 'No description provided'}
                </p>
                {dept.departmentHeadId && (
                  <p className="mt-2 text-xs text-slate-600 dark:text-[#A1A1AA]">
                    Head: <strong className="dark:text-[#F1F5F9]">{dept.departmentHeadId.name}</strong>
                  </p>
                )}
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-[#27272A]">
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-[#F1F5F9]">
                      {dept.stats?.candidates || 0}
                    </p>
                    <p className="text-[10px] text-slate-400 dark:text-[#71717A]">Candidates</p>
                  </div>
                  <div>
                    <p className="font-bold text-emerald-600 dark:text-[#34D399]">{dept.stats?.activeInterns || 0}</p>
                    <p className="text-[10px] text-slate-400 dark:text-[#71717A]">Interns</p>
                  </div>
                  <div>
                    <p className="font-bold text-indigo-600 dark:text-[#818CF8]">{dept.stats?.employees || 0}</p>
                    <p className="text-[10px] text-slate-400 dark:text-[#71717A]">Employees</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-700 dark:text-[#A1A1AA]">
                      {dept.stats?.openJobs || 0}
                    </p>
                    <p className="text-[10px] text-slate-400 dark:text-[#71717A]">Open Jobs</p>
                  </div>
                </div>

                <div className="mt-3 flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailDeptId(dept._id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:hover:bg-[#1A1A1F]"
                  >
                    <Eye className="h-3.5 w-3.5" /> Details
                  </button>
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDept(dept);
                          reset({
                            name: dept.name,
                            code: dept.code,
                            description: dept.description || '',
                            departmentHeadId: dept.departmentHeadId?._id || '',
                          });
                          setModalOpen(true);
                        }}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                        title="Edit"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      {dept.isActive ? (
                        <button
                          type="button"
                          onClick={() => setDeactivateTarget(dept)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FB7185]"
                          title="Deactivate / Delete"
                        >
                          <PowerOff className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => activateMutation.mutate(dept._id)}
                          disabled={
                            activateMutation.isPending && activateMutation.variables === dept._id
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-[#34D399]/30 dark:bg-[#34D399]/15 dark:text-[#34D399] dark:hover:bg-[#34D399]/25"
                          title="Activate Department"
                        >
                          <Power className="h-3.5 w-3.5" />{' '}
                          {activateMutation.isPending && activateMutation.variables === dept._id
                            ? 'Activating...'
                            : 'Activate'}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Department Modal */}
      <FormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingDept ? 'Edit Department' : 'Add Department'}
      >
        <form onSubmit={handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Department Name <span className="text-rose-500">*</span>
              </label>
              <input
                {...register('name')}
                placeholder="e.g. Digital Marketing"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
              {errors.name && <p className="mt-1 text-xs text-rose-500">{errors.name.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Department Code <span className="text-rose-500">*</span>
              </label>
              <input
                {...register('code')}
                placeholder="e.g. DM"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm uppercase dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
              {errors.code && <p className="mt-1 text-xs text-rose-500">{errors.code.message}</p>}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Department Head
            </label>
            <Select
              value={watch('departmentHeadId') || ''}
              onChange={(v) => setValue('departmentHeadId', v, { shouldValidate: true, shouldDirty: true })}
              placeholder="None assigned"
              options={[
                { value: '', label: 'None assigned' },
                ...assignableUsers.map((u) => ({
                  value: u._id,
                  label: `${u.name} (${u.role})`,
                })),
              ]}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Description
            </label>
            <textarea
              rows={2}
              {...register('description')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
          </div>

          <div className="flex justify-end gap-2">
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
              {saveMutation.isPending ? 'Saving...' : 'Save Department'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Department Details Modal */}
      <FormModal
        open={Boolean(detailDeptId)}
        onClose={() => setDetailDeptId(null)}
        title={deptDetail?.department?.name || 'Department Details'}
        maxWidth="max-w-3xl"
      >
        {deptDetail && (
          <div className="space-y-5 text-xs">
            <div>
              <h4 className="mb-2 font-semibold uppercase text-slate-500">
                Interns ({deptDetail.internships.length})
              </h4>
              {deptDetail.internships.length === 0 ? (
                <p className="text-slate-400">No interns in this department.</p>
              ) : (
                <div className="space-y-2">
                  {deptDetail.internships.map((i) => (
                    <div
                      key={i._id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 dark:border-[#27272A]"
                    >
                      <span>
                        <strong>{i.candidateId?.fullName}</strong> · {i.positionId?.title}
                      </span>
                      <StatusBadge status={i.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 font-semibold uppercase text-slate-500">
                Employees ({deptDetail.employees.length})
              </h4>
              {deptDetail.employees.length === 0 ? (
                <p className="text-slate-400">No employees in this department.</p>
              ) : (
                <div className="space-y-2">
                  {deptDetail.employees.map((e) => (
                    <div
                      key={e._id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 dark:border-[#27272A]"
                    >
                      <span>
                        <strong>{e.fullName}</strong> ({e.employeeCode}) · {e.designation}
                      </span>
                      <StatusBadge status={e.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 font-semibold uppercase text-slate-500">
                Candidates ({deptDetail.candidates.length})
              </h4>
              {deptDetail.candidates.length === 0 ? (
                <p className="text-slate-400">No active candidates in this department.</p>
              ) : (
                <div className="space-y-2">
                  {deptDetail.candidates.map((c) => (
                    <div
                      key={c._id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 dark:border-[#27272A]"
                    >
                      <span>
                        <strong>{c.fullName}</strong> · {c.jobId?.title}
                      </span>
                      <StatusBadge status={c.stage} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </FormModal>

      <ConfirmationDialog
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => deactivateMutation.mutate(deactivateTarget._id)}
        loading={deactivateMutation.isPending}
        title="Deactivate or Delete Department"
        message={`If ${deactivateTarget?.name} has active candidates, interns, employees, or jobs, it will be deactivated safely instead of deleted.`}
        confirmText="Proceed"
      />
    </div>
  );
};
