import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, Star, MessageSquare } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { Select } from '../../components/common/Select';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';

export const EvaluationsPage = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const portalRole = pathname.startsWith('/intern-management/mentor')
    ? 'mentor'
    : pathname.startsWith('/intern-management/guide')
    ? 'guide'
    : pathname.startsWith('/intern-management/intern')
    ? 'intern'
    : user?.role;
  const canEvaluate = ['mentor', 'admin'].includes(portalRole);

  const [form, setForm] = useState({
    internshipId: '',
    periodLabel: 'Monthly Evaluation',
    qualityScore: 4,
    productivityScore: 4,
    communicationScore: 4,
    learningScore: 4,
    overallScore: 4,
    strengths: '',
    areasForImprovement: '',
    comments: '',
  });

  const { data: evaluations = [], isLoading } = useQuery({
    queryKey: ['intern-evaluations'],
    queryFn: async () => (await api.get('/intern-portal/evaluations')).data.data,
    refetchInterval: 15000,
  });

  const { data: mentorData } = useQuery({
    queryKey: ['mentor-dashboard'],
    queryFn: async () => (await api.get('/intern-portal/mentor/dashboard')).data.data,
    enabled: canEvaluate,
  });

  const createMutation = useMutation({
    mutationFn: (payload) => api.post('/intern-portal/evaluations', payload),
    onSuccess: () => {
      toast.success('Performance evaluation submitted');
      setForm((p) => ({ ...p, strengths: '', areasForImprovement: '', comments: '' }));
      queryClient.invalidateQueries({ queryKey: ['intern-evaluations'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const internships = mentorData?.internships || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={canEvaluate ? 'Performance Evaluations' : 'My Feedback & Evaluations'}
        subtitle={
          canEvaluate
            ? 'Submit periodic mentor evaluations separating subjective assessments from task counts'
            : 'View your periodic mentor evaluations and structured performance feedback'
        }
      />

      <div className={`grid grid-cols-1 gap-6 ${canEvaluate ? 'lg:grid-cols-2' : ''}`}>
        <DashboardCard title={`Evaluations (${evaluations.length})`}>
          {isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : evaluations.length === 0 ? (
            <EmptyState icon={Award} title="No evaluations yet" description="Periodic mentor evaluations will appear here." />
          ) : (
            <div className="space-y-3">
              {evaluations.map((ev) => (
                <div key={ev._id} className="rounded-lg border border-slate-200 p-4 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                        {ev.periodLabel} {ev.internshipId?.candidateId?.fullName ? `· ${ev.internshipId.candidateId.fullName}` : ''}
                      </p>
                      <p className="text-xs text-slate-500">
                        By {ev.mentorId?.name || 'Mentor'} · {new Date(ev.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                      <Star className="h-3.5 w-3.5" /> {ev.overallScore} / 5
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-zinc-300">
                    <span>Work Quality: {ev.qualityScore}/5</span>
                    <span>Productivity: {ev.productivityScore}/5</span>
                    <span>Communication: {ev.communicationScore}/5</span>
                    <span>Learning Speed: {ev.learningScore}/5</span>
                  </div>
                  {ev.strengths && <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400"><strong>Strengths:</strong> {ev.strengths}</p>}
                  {ev.areasForImprovement && <p className="mt-1 text-xs text-amber-600 dark:text-amber-400"><strong>Improvements:</strong> {ev.areasForImprovement}</p>}
                  {ev.comments && <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">{ev.comments}</p>}
                </div>
              ))}
            </div>
          )}
        </DashboardCard>

        {canEvaluate && (
          <DashboardCard title="Submit Periodic Evaluation">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!form.internshipId) {
                  toast.error('Please select an intern');
                  return;
                }
                createMutation.mutate({
                  ...form,
                  qualityScore: Number(form.qualityScore),
                  productivityScore: Number(form.productivityScore),
                  communicationScore: Number(form.communicationScore),
                  learningScore: Number(form.learningScore),
                  overallScore: Number(form.overallScore),
                });
              }}
              className="space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Intern <span className="text-rose-500">*</span></label>
                <Select
                  value={form.internshipId}
                  onChange={(val) => setForm({ ...form, internshipId: val })}
                  placeholder="Select an intern..."
                  options={internships.map((i) => ({
                    value: i._id,
                    label: `${i.candidateId?.fullName || i.internshipCode} (${i.departmentId?.name || ''})`,
                  }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Evaluation Period <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  value={form.periodLabel}
                  onChange={(e) => setForm({ ...form, periodLabel: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  ['qualityScore', 'Work Quality (1–5)'],
                  ['productivityScore', 'Productivity (1–5)'],
                  ['communicationScore', 'Communication (1–5)'],
                  ['learningScore', 'Learning Speed (1–5)'],
                  ['overallScore', 'Overall Rating (1–5)'],
                ].map(([field, label]) => (
                  <div key={field}>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">{label}</label>
                    <input
                      type="number"
                      min="1"
                      max="5"
                      required
                      value={form[field]}
                      onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                    />
                  </div>
                ))}
              </div>
              <textarea
                rows={2}
                value={form.strengths}
                onChange={(e) => setForm({ ...form, strengths: e.target.value })}
                placeholder="Key strengths..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
              <textarea
                rows={2}
                value={form.areasForImprovement}
                onChange={(e) => setForm({ ...form, areasForImprovement: e.target.value })}
                placeholder="Areas for improvement..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
              <textarea
                rows={2}
                value={form.comments}
                onChange={(e) => setForm({ ...form, comments: e.target.value })}
                placeholder="Additional feedback..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <MessageSquare className="h-3.5 w-3.5" /> {createMutation.isPending ? 'Saving...' : 'Submit Evaluation'}
              </button>
            </form>
          </DashboardCard>
        )}
      </div>
    </div>
  );
};
