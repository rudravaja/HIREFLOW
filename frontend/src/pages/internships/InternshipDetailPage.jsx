import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  CheckCircle2,
  CalendarPlus,
  XCircle,
  UserPlus,
  AlertTriangle,
  Star,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { FormModal } from '../../components/common/FormModal';

const convertSchema = z.object({
  departmentId: z.string().min(1, 'Department is required'),
  designation: z.string().min(2, 'Designation is required'),
  employmentType: z.enum(['Full-time', 'Part-time', 'Contract']),
  joiningDate: z.string().min(1, 'Joining date is required'),
  salary: z.string().optional(),
  reportingManagerId: z.string().optional(),
  offerStatus: z.enum(['Pending', 'Issued', 'Accepted']),
});

export const InternshipDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'admin';

  const [noteText, setNoteText] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewSummary, setReviewSummary] = useState('');

  const [actionModal, setActionModal] = useState(null); // 'complete' | 'extend' | 'terminate'
  const [actionRemarks, setActionRemarks] = useState('');
  const [newEndDate, setNewEndDate] = useState('');
  const [terminationReason, setTerminationReason] = useState('');
  const [convertOpen, setConvertOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['internship-detail', id],
    queryFn: async () => (await api.get(`/internships/${id}`)).data.data,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments-active'],
    queryFn: async () => (await api.get('/departments?isActive=true')).data.data,
    enabled: isAdmin && convertOpen,
  });

  const { data: managers = [] } = useQuery({
    queryKey: ['assignable-managers'],
    queryFn: async () => (await api.get('/users/assignable')).data.data,
    enabled: isAdmin && convertOpen,
  });

  const addNoteMutation = useMutation({
    mutationFn: () => api.post(`/internships/${id}/progress-notes`, { note: noteText }),
    onSuccess: () => {
      toast.success('Progress note added');
      setNoteText('');
      queryClient.invalidateQueries({ queryKey: ['internship-detail', id] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const addReviewMutation = useMutation({
    mutationFn: () =>
      api.post(`/internships/${id}/reviews`, { rating: reviewRating, summary: reviewSummary }),
    onSuccess: () => {
      toast.success('Performance review saved');
      setReviewSummary('');
      queryClient.invalidateQueries({ queryKey: ['internship-detail', id] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const completionMutation = useMutation({
    mutationFn: () =>
      api.post(`/internships/${id}/completion`, {
        action: actionModal,
        remarks: actionRemarks,
        newEndDate: actionModal === 'extend' ? newEndDate : undefined,
        terminationReason: actionModal === 'terminate' ? terminationReason : undefined,
      }),
    onSuccess: () => {
      toast.success('Internship status updated');
      setActionModal(null);
      queryClient.invalidateQueries({ queryKey: ['internship-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['internships'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const convertForm = useForm({
    resolver: zodResolver(convertSchema),
    defaultValues: {
      employmentType: 'Full-time',
      offerStatus: 'Issued',
      joiningDate: new Date().toISOString().split('T')[0],
    },
  });

  const convertMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        ...values,
        salary: values.salary ? Number(values.salary) : null,
      };
      return (await api.post(`/internships/${id}/convert`, payload)).data;
    },
    onSuccess: () => {
      toast.success('Intern converted to Employee! Onboarding checklist generated.');
      setConvertOpen(false);
      queryClient.invalidateQueries({ queryKey: ['internship-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (isLoading) return <LoadingSkeleton rows={8} />;

  const intern = data?.internship;
  const employee = data?.employee;
  if (!intern) return null;

  const daysRemaining = Math.ceil(
    (new Date(intern.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  );
  const showEndingAlert = intern.status === 'Active' && daysRemaining <= 7;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${intern.candidateId?.fullName} — ${intern.internshipCode}`}
        subtitle={`${intern.positionId?.title} · ${intern.departmentId?.name} Department`}
        breadcrumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Internships', to: '/internships' },
          { label: intern.internshipCode },
        ]}
        actions={
          isAdmin && (
            <>
              {intern.status === 'Active' && (
                <>
                  <button
                    type="button"
                    onClick={() => setActionModal('extend')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:hover:bg-[#18181B]"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" /> Extend
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionModal('complete')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve Completion
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionModal('terminate')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-[#FB7185]/30 dark:bg-[#FB7185]/15 dark:text-[#FB7185] dark:hover:bg-[#FB7185]/25"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Terminate
                  </button>
                </>
              )}
              {!employee && intern.status !== 'Terminated' && (
                <button
                  type="button"
                  onClick={() => {
                    convertForm.reset({
                      departmentId: intern.departmentId?._id || '',
                      designation: intern.positionId?.title?.replace(/\s*Intern$/i, '') || '',
                      employmentType: 'Full-time',
                      joiningDate: new Date().toISOString().split('T')[0],
                      offerStatus: 'Issued',
                    });
                    setConvertOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Convert to Employee
                </button>
              )}
            </>
          )
        }
      />

      {showEndingAlert && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-800 dark:border-[#FBBF24]/30 dark:bg-[#FBBF24]/10 dark:text-[#FBBF24]">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">
              Upcoming Internship Completion ({daysRemaining <= 0 ? 'End date reached' : `in ${daysRemaining} day(s)`})
            </p>
            <p className="mt-0.5">
              Please review internship performance and manually approve completion, extend, or convert to full-time employee.
            </p>
          </div>
        </div>
      )}

      {employee && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-[#34D399]/30 dark:bg-[#34D399]/10">
          <div>
            <p className="text-sm font-semibold text-emerald-900 dark:text-[#34D399]">
              Converted to Employee ({employee.employeeCode})
            </p>
            <p className="text-xs text-emerald-700 dark:text-[#A1A1AA]">
              {employee.designation} · {employee.departmentId?.name} · Status: {employee.status}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/employees')}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            View in Employees
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Overview */}
        <div className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Internship Details
            </h2>
            <StatusBadge status={intern.status} />
          </div>
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Department</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">{intern.departmentId?.name}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Position</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">{intern.positionId?.title}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Mentor</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">{intern.mentorId?.name || 'Unassigned'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Work Mode</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">{intern.workMode}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">Start Date</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">
                {new Date(intern.startDate).toLocaleDateString()}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400 dark:text-[#71717A]">End Date</dt>
              <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">
                {new Date(intern.endDate).toLocaleDateString()}
              </dd>
            </div>
            {intern.stipend !== null && (
              <div className="flex justify-between">
                <dt className="text-slate-400 dark:text-[#71717A]">Stipend</dt>
                <dd className="font-medium text-slate-800 dark:text-[#F1F5F9]">
                  {intern.stipend.toLocaleString()} / mo
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Right: Progress Notes & Performance Reviews */}
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Progress Notes
            </h2>
            {isAdmin && (
              <div className="mb-4 flex gap-2">
                <input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add weekly progress note..."
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                />
                <button
                  type="button"
                  disabled={!noteText.trim() || addNoteMutation.isPending}
                  onClick={() => addNoteMutation.mutate()}
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Add Note
                </button>
              </div>
            )}
            {!intern.progressNotes?.length ? (
              <p className="text-xs text-slate-400">No progress notes recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {intern.progressNotes.map((n, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-100 p-3 text-xs dark:border-slate-800"
                  >
                    <p className="text-slate-800 dark:text-slate-200">{n.note}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {n.addedBy?.name || 'Admin'} · {new Date(n.addedAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Performance Reviews
            </h2>
            {isAdmin && (
              <div className="mb-4 flex flex-col gap-2 sm:flex-row">
                <select
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} / 5 Stars
                    </option>
                  ))}
                </select>
                <input
                  value={reviewSummary}
                  onChange={(e) => setReviewSummary(e.target.value)}
                  placeholder="Performance review summary..."
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                />
                <button
                  type="button"
                  disabled={!reviewSummary.trim() || addReviewMutation.isPending}
                  onClick={() => addReviewMutation.mutate()}
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Save Review
                </button>
              </div>
            )}
            {!intern.performanceReviews?.length ? (
              <p className="text-xs text-slate-400">No performance reviews yet.</p>
            ) : (
              <div className="space-y-2.5">
                {intern.performanceReviews.map((r, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-100 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-center gap-1 font-semibold text-amber-500">
                      <Star className="h-3.5 w-3.5 fill-amber-400" /> {r.rating} / 5
                    </div>
                    <p className="mt-1 text-slate-800 dark:text-slate-200">{r.summary}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {r.reviewedBy?.name || 'Reviewer'} · {new Date(r.reviewedAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Completion / Extend / Terminate Modal */}
      <FormModal
        open={Boolean(actionModal)}
        onClose={() => setActionModal(null)}
        title={
          actionModal === 'complete'
            ? 'Approve Internship Completion'
            : actionModal === 'extend'
              ? 'Extend Internship'
              : 'Terminate Internship'
        }
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          {actionModal === 'extend' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                New End Date *
              </label>
              <input
                type="date"
                value={newEndDate}
                onChange={(e) => setNewEndDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
          )}
          {actionModal === 'terminate' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Termination Reason *
              </label>
              <input
                value={terminationReason}
                onChange={(e) => setTerminationReason(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Remarks
            </label>
            <textarea
              rows={2}
              value={actionRemarks}
              onChange={(e) => setActionRemarks(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActionModal(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => completionMutation.mutate()}
              disabled={completionMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Confirm
            </button>
          </div>
        </div>
      </FormModal>

      {/* Convert to Employee Modal */}
      <FormModal
        open={convertOpen}
        onClose={() => setConvertOpen(false)}
        title="Convert Intern to Full-Time Employee"
        subtitle={`Preserves ${intern.internshipCode} history and creates an employee + onboarding checklist`}
      >
        <form
          onSubmit={convertForm.handleSubmit((v) => convertMutation.mutate(v))}
          className="space-y-4"
        >
          <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">
            <p>
              <strong>Candidate:</strong> {intern.candidateId?.fullName} ({intern.candidateId?.email})
            </p>
            <p className="mt-0.5 text-slate-500">
              <strong>Previous Department:</strong> {intern.departmentId?.name} ({intern.positionId?.title})
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                New Department *
              </label>
              <select
                {...convertForm.register('departmentId')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              >
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Designation *
              </label>
              <input
                {...convertForm.register('designation')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Employment Type
              </label>
              <select
                {...convertForm.register('employmentType')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              >
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Joining Date *
              </label>
              <input
                type="date"
                {...convertForm.register('joiningDate')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Annual Salary
              </label>
              <input
                type="number"
                {...convertForm.register('salary')}
                placeholder="500000"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Reporting Manager
              </label>
              <select
                {...convertForm.register('reportingManagerId')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              >
                <option value="">Select manager</option>
                {managers.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Offer Status
              </label>
              <select
                {...convertForm.register('offerStatus')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              >
                <option value="Issued">Issued</option>
                <option value="Accepted">Accepted</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConvertOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={convertMutation.isPending}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              {convertMutation.isPending ? 'Converting...' : 'Confirm Conversion'}
            </button>
          </div>
        </form>
      </FormModal>
    </div>
  );
};
