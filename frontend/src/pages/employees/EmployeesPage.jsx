import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Plus, UserCheck, ClipboardList, CheckSquare, Square, Lock } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { DataTable } from '../../components/common/DataTable';
import { SearchBar } from '../../components/common/SearchBar';
import { FilterDropdown } from '../../components/common/FilterDropdown';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FormModal } from '../../components/common/FormModal';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';
import { Select } from '../../components/common/Select';

const employeeSchema = z.object({
  fullName: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  phone: z.string().optional(),
  departmentId: z.string().min(1, 'Department is required'),
  designation: z.string().min(2, 'Designation is required'),
  joiningDate: z.string().min(1, 'Joining date is required'),
  employmentType: z.enum(['Full-time', 'Part-time', 'Contract']),
  salary: z.string().optional(),
});

export const EmployeesPage = () => {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [page, setPage] = useState(1);

  const [addOpen, setAddOpen] = useState(false);
  const [onboardingEmpId, setOnboardingEmpId] = useState(null);

  const { data: departments = [] } = useQuery({
    queryKey: ['departments-active'],
    queryFn: async () => (await api.get('/departments?isActive=true')).data.data,
  });

  const { data: employeesRes, isLoading } = useQuery({
    queryKey: ['employees', { search, departmentId, status, page }],
    queryFn: async () => {
      const params = new URLSearchParams({ page, limit: 15 });
      if (search) params.set('search', search);
      if (departmentId) params.set('departmentId', departmentId);
      if (status) params.set('status', status);
      return (await api.get(`/employees?${params.toString()}`)).data;
    },
  });

  const { data: empDetail } = useQuery({
    queryKey: ['employee-detail', onboardingEmpId],
    queryFn: async () => (await api.get(`/employees/${onboardingEmpId}`)).data.data,
    enabled: Boolean(onboardingEmpId),
  });

  const empForm = useForm({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      employmentType: 'Full-time',
      joiningDate: new Date().toISOString().split('T')[0],
    },
  });

  const createMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        ...values,
        salary: values.salary ? Number(values.salary) : null,
      };
      return (await api.post('/employees', payload)).data;
    },
    onSuccess: () => {
      toast.success('Employee added and onboarding initiated');
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setAddOpen(false);
      empForm.reset();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const toggleTaskMutation = useMutation({
    mutationFn: ({ employeeId, key, completed }) =>
      api.patch(`/onboardings/${employeeId}/tasks`, { key, completed }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee-detail', onboardingEmpId] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Onboarding task updated');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const summary = employeesRes?.meta?.summary || {};

  const columns = [
    {
      key: 'employeeCode',
      label: 'Employee ID',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-[#818CF8]">
          {row.employeeCode}
        </span>
      ),
    },
    {
      key: 'fullName',
      label: 'Name',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-[#F1F5F9]">{row.fullName}</p>
          <p className="text-xs text-slate-400 dark:text-[#71717A]">{row.email}</p>
        </div>
      ),
    },
    { key: 'department', label: 'Department', render: (row) => row.departmentId?.name || '—' },
    { key: 'designation', label: 'Designation' },
    {
      key: 'joiningDate',
      label: 'Joining Date',
      render: (row) => new Date(row.joiningDate).toLocaleDateString(),
    },
    {
      key: 'onboarding',
      label: 'Onboarding',
      render: (row) => {
        const progress = row.onboarding?.progress ?? 0;
        return (
          <div className="w-28">
            <div className="mb-1 flex justify-between text-[11px] font-medium">
              <span>{progress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#18181B]">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all dark:bg-[#818CF8]"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOnboardingEmpId(row._id);
          }}
          className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:bg-[#818CF8]/15 dark:text-[#818CF8] dark:hover:bg-[#818CF8]/25"
        >
          <ClipboardList className="h-3.5 w-3.5" /> Checklist
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employees & Onboarding"
        subtitle="Manage employees, converted interns, and 10-step onboarding checklists"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Employees' }]}
        actions={
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> Add Employee
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <DashboardCard
          title="Total Employees"
          value={summary.totalEmployees || 0}
          icon={UserCheck}
          accentColor="indigo"
        />
        <DashboardCard
          title="Active Employees"
          value={summary.activeEmployees || 0}
          icon={UserCheck}
          accentColor="emerald"
        />
        <DashboardCard
          title="Pending Onboarding"
          value={summary.pendingOnboarding || 0}
          icon={ClipboardList}
          accentColor="amber"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchBar
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search name, email, ID, designation..."
          className="w-full sm:w-64"
        />
        <FilterDropdown
          value={departmentId}
          onChange={(v) => {
            setDepartmentId(v);
            setPage(1);
          }}
          allLabel="All Departments"
          options={departments.map((d) => ({ value: d._id, label: d.name }))}
        />
        <FilterDropdown
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          allLabel="All Statuses"
          options={['Onboarding', 'Active', 'Inactive', 'Terminated'].map((s) => ({
            value: s,
            label: s,
          }))}
        />
      </div>

      <DataTable
        columns={columns}
        data={employeesRes?.data || []}
        loading={isLoading}
        pagination={employeesRes?.meta}
        onPageChange={setPage}
        onRowClick={(row) => setOnboardingEmpId(row._id)}
        emptyTitle="No employees found"
        emptyDescription="Add an employee or convert a completed intern."
      />

      {/* Add Employee Modal */}
      <FormModal open={addOpen} onClose={() => setAddOpen(false)} title="Add New Employee">
        <form
          onSubmit={empForm.handleSubmit((v) => createMutation.mutate(v))}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                {...empForm.register('fullName')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Email <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                {...empForm.register('email')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Department <span className="text-rose-500">*</span>
              </label>
              <Select
                value={empForm.watch('departmentId') || ''}
                onChange={(v) =>
                  empForm.setValue('departmentId', v, { shouldValidate: true, shouldDirty: true })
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
                {...empForm.register('designation')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Joining Date <span className="text-rose-500">*</span>
              </label>
              <DatePicker
                value={empForm.watch('joiningDate') || ''}
                onChange={(v) =>
                  empForm.setValue('joiningDate', v, { shouldValidate: true, shouldDirty: true })
                }
                minDate={getTodayYMD()}
                placeholder="Select joining date"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Employment Type
              </label>
              <Select
                value={empForm.watch('employmentType') || 'Full-time'}
                onChange={(v) =>
                  empForm.setValue('employmentType', v, { shouldValidate: true, shouldDirty: true })
                }
                options={['Full-time', 'Part-time', 'Contract']}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              {createMutation.isPending ? 'Creating...' : 'Create Employee'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Onboarding Checklist Modal */}
      <FormModal
        open={Boolean(onboardingEmpId)}
        onClose={() => setOnboardingEmpId(null)}
        title={`Onboarding Checklist — ${empDetail?.employee?.fullName || ''}`}
        subtitle={`${empDetail?.employee?.employeeCode || ''} · ${empDetail?.employee?.designation || ''}`}
      >
        {empDetail?.onboarding && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50 p-3 dark:border-[#27272A] dark:bg-[#18181B]">
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-[#F1F5F9]">
                  Progress: {empDetail.onboarding.progress}%
                </p>
                <p className="text-[11px] text-slate-400 dark:text-[#A1A1AA]">
                  Complete steps in sequence. Employee becomes Active automatically at 100%.
                </p>
              </div>
              <StatusBadge status={empDetail.onboarding.status} />
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#27272A]">
              {(() => {
                const checklist = empDetail.onboarding.checklist;
                const firstIncompleteIdx = checklist.findIndex((t) => !(t.completed || t.waived));
                let lastCompletedIdx = -1;
                checklist.forEach((t, i) => {
                  if (t.completed || t.waived) lastCompletedIdx = i;
                });

                return checklist.map((task, idx) => {
                  const isDone = task.completed || task.waived;
                  const canToggle =
                    !toggleTaskMutation.isPending &&
                    (idx === firstIncompleteIdx || idx === lastCompletedIdx);
                  const isLocked = !isDone && idx !== firstIncompleteIdx;

                  return (
                    <button
                      key={task.key}
                      type="button"
                      disabled={!canToggle}
                      onClick={() =>
                        toggleTaskMutation.mutate({
                          employeeId: onboardingEmpId,
                          key: task.key,
                          completed: !task.completed,
                        })
                      }
                      className={`flex w-full items-center justify-between py-2.5 text-left text-xs transition ${
                        canToggle
                          ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-[#18181B]'
                          : 'cursor-not-allowed opacity-60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        {isDone ? (
                          <CheckSquare className="h-4 w-4 text-emerald-600 dark:text-[#34D399]" />
                        ) : isLocked ? (
                          <Lock className="h-4 w-4 text-slate-400 dark:text-[#71717A]" />
                        ) : (
                          <Square className="h-4 w-4 text-indigo-500 dark:text-[#818CF8]" />
                        )}
                        <span
                          className={
                            isDone
                              ? 'font-medium text-slate-400 line-through dark:text-[#71717A]'
                              : idx === firstIncompleteIdx
                                ? 'font-semibold text-indigo-600 dark:text-[#818CF8]'
                                : 'font-medium text-slate-800 dark:text-[#F1F5F9]'
                          }
                        >
                          {idx + 1}. {task.label}
                        </span>
                      </div>
                      {task.completedAt ? (
                        <span className="text-[10px] text-slate-400 dark:text-[#71717A]">
                          {new Date(task.completedAt).toLocaleDateString()}
                        </span>
                      ) : idx === firstIncompleteIdx ? (
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:bg-[#818CF8]/15 dark:text-[#818CF8]">
                          Next
                        </span>
                      ) : null}
                    </button>
                  );
                });
              })()}
            </div>
          </div>
        )}
      </FormModal>
    </div>
  );
};
