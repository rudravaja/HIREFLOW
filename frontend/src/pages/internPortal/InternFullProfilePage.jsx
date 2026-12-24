import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowLeft,
  User,
  ClipboardList,
  BookOpen,
  FileCheck2,
  Award,
  AlertTriangle,
  ExternalLink,
  Star,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const InternFullProfilePage = () => {
  const { internshipId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');

  const [evalForm, setEvalForm] = useState({
    periodLabel: 'Monthly Review',
    qualityScore: 4,
    productivityScore: 4,
    communicationScore: 4,
    learningScore: 4,
    overallScore: 4,
    strengths: '',
    areasForImprovement: '',
    comments: '',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['intern-full-profile', internshipId],
    queryFn: async () => (await api.get(`/intern-portal/admin/interns/${internshipId}`)).data.data,
    refetchInterval: 15000,
  });

  const evalMutation = useMutation({
    mutationFn: (payload) => api.post('/intern-portal/evaluations', payload),
    onSuccess: () => {
      toast.success('Performance evaluation saved');
      setEvalForm((p) => ({ ...p, strengths: '', areasForImprovement: '', comments: '' }));
      queryClient.invalidateQueries({ queryKey: ['intern-full-profile', internshipId] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;

  const internship = data?.internship;
  if (!internship) {
    return <EmptyState icon={User} title="Intern profile not found" description="Unable to load internship record." />;
  }

  const tasks = data?.tasks || [];
  const progressUpdates = data?.progressUpdates || [];
  const submissions = data?.submissions || [];
  const dailyLogs = data?.dailyLogs || [];
  const evaluations = data?.evaluations || [];
  const activityLogs = data?.activityLogs || [];
  const a = data?.analytics || {};
  const canEvaluate = ['admin', 'mentor'].includes(user?.role);

  const tabs = [
    { id: 'overview', label: 'Overview & Performance' },
    { id: 'tasks', label: `Tasks (${tasks.length})` },
    { id: 'progress', label: `Daily Progress (${progressUpdates.length})` },
    { id: 'logs', label: `Work Logs (${dailyLogs.length})` },
    { id: 'submissions', label: `Submissions (${submissions.length})` },
    { id: 'feedback', label: `Evaluations (${evaluations.length})` },
    { id: 'history', label: `Activity History (${activityLogs.length})` },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={internship.candidateId?.fullName || 'Intern Profile'}
        subtitle={`${internship.internshipCode} · ${internship.positionId?.title || 'Intern'} · ${internship.departmentId?.name || ''}`}
        actions={
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#27272A] dark:bg-[#121215]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Personal Info</span>
            <StatusBadge status={internship.status} />
          </div>
          <p className="mt-2 font-semibold text-slate-900 dark:text-[#F1F5F9]">{internship.candidateId?.fullName}</p>
          <p className="text-xs text-slate-500">{internship.candidateId?.email}</p>
          <p className="text-xs text-slate-500">{internship.candidateId?.phone || '—'}</p>
          <p className="mt-2 text-xs text-slate-600 dark:text-zinc-300">
            {internship.candidateId?.college ? `${internship.candidateId.college} · ` : ''}
            {internship.candidateId?.education || ''}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#27272A] dark:bg-[#121215]">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Internship & Mentor</span>
          <p className="mt-2 font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Mentor: {internship.mentorId?.name || 'Unassigned'}
          </p>
          <p className="text-xs text-slate-500">{internship.mentorId?.email || ''}</p>
          <p className="mt-2 text-xs text-slate-600 dark:text-zinc-300">
            {formatDate(internship.startDate)} – {formatDate(internship.endDate)} ({internship.duration || '—'})
          </p>
          <p className="text-xs text-slate-500">Login: {internship.internUserId?.email || 'Not linked'}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#27272A] dark:bg-[#121215]">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Objective & Mentor Metrics</span>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div>
              <p className="text-slate-500">Completion</p>
              <p className="text-base font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">{a.completionRate ?? 0}%</p>
            </div>
            <div>
              <p className="text-slate-500">On-Time Rate</p>
              <p className="text-base font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">{a.onTimeRate ?? 0}%</p>
            </div>
            <div>
              <p className="text-slate-500">Hours Logged</p>
              <p className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9] tabular-nums">{a.totalTimeLogged ?? 0}h</p>
            </div>
            <div>
              <p className="text-slate-500">Mentor Rating</p>
              <p className="text-base font-semibold text-amber-500 tabular-nums">
                {a.avgEvaluationScore ? `${a.avgEvaluationScore}/5` : '—'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-[#27272A]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`border-b-2 px-4 py-2.5 text-xs font-medium transition ${
              tab === t.id
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-zinc-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <DashboardCard title="Technologies & Skills Learned">
            <div className="flex flex-wrap gap-2">
              {Array.from(new Set([...(a.technologiesLearned || []), ...(internship.candidateId?.skills || [])])).length === 0 ? (
                <p className="text-xs text-slate-500">No technologies recorded yet.</p>
              ) : (
                Array.from(new Set([...(a.technologiesLearned || []), ...(internship.candidateId?.skills || [])])).map((tech) => (
                  <span key={tech} className="rounded-full bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    {tech}
                  </span>
                ))
              )}
            </div>
          </DashboardCard>
          <DashboardCard title="Measured Productivity vs Subjective Assessment">
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Tasks Completed / Total</dt>
                <dd className="font-semibold tabular-nums">{a.completedTasks ?? 0} / {a.totalTasks ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Overdue Tasks</dt>
                <dd className="font-semibold text-rose-500 tabular-nums">{a.overdueTasks ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Submission Approval Rate</dt>
                <dd className="font-semibold tabular-nums">{a.approvalRate ?? 0}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Revision Requests</dt>
                <dd className="font-semibold tabular-nums">{a.revisionCount ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Daily Work Logs Submitted</dt>
                <dd className="font-semibold tabular-nums">{a.totalLogs ?? 0}</dd>
              </div>
            </dl>
          </DashboardCard>
        </div>
      )}

      {tab === 'tasks' && (
        <DashboardCard title="Assigned Tasks">
          {tasks.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No tasks assigned" />
          ) : (
            <div className="space-y-2.5">
              {tasks.map((t) => (
                <div
                  key={t._id}
                  onClick={() =>
                    navigate(
                      user?.role === 'mentor'
                        ? `/intern-management/mentor/tasks/${t._id}`
                        : `/intern-management/guide/tasks/${t._id}`
                    )
                  }
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 p-3 hover:border-indigo-500/40 dark:border-zinc-800"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">{t.taskCode}</span>
                      <span className="text-sm font-medium">{t.title}</span>
                      {t.isOverdue && <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />}
                    </div>
                    <p className="text-xs text-slate-500">Due {formatDate(t.dueDate)} · {t.progressPercent}%</p>
                  </div>
                  <div className="flex gap-2">
                    <StatusBadge status={t.priority} />
                    <StatusBadge status={t.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      )}

      {tab === 'progress' && (
        <DashboardCard title="Daily Progress History">
          {progressUpdates.length === 0 ? (
            <EmptyState title="No progress updates yet" />
          ) : (
            <div className="space-y-2.5">
              {progressUpdates.map((u) => (
                <div key={u._id} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-zinc-800">
                  <div className="flex justify-between font-semibold">
                    <span>{u.taskId?.taskCode} · {u.taskId?.title}</span>
                    <span className="text-indigo-500">{u.progressPercent}% · {u.timeSpentHours}h</span>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-zinc-300">{u.workCompleted}</p>
                  <p className="mt-1 text-slate-400">{formatDate(u.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      )}

      {tab === 'logs' && (
        <DashboardCard title="Daily Work Logs">
          {dailyLogs.length === 0 ? (
            <EmptyState icon={BookOpen} title="No daily logs yet" />
          ) : (
            <div className="space-y-3">
              {dailyLogs.map((l) => (
                <div key={l._id} className="rounded-lg border border-slate-200 p-3.5 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold tabular-nums">{l.reportDate} · {l.timeSpentHours}h</span>
                    <StatusBadge status={l.status} />
                  </div>
                  <p className="mt-2 text-xs text-slate-700 dark:text-zinc-300">{l.workSummary}</p>
                  {l.mentorComment && (
                    <p className="mt-2 rounded bg-indigo-500/10 p-2 text-xs text-indigo-700 dark:text-indigo-300">
                      <strong>Mentor ({l.reviewedBy?.name || 'Mentor'}):</strong> {l.mentorComment}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      )}

      {tab === 'submissions' && (
        <DashboardCard title="Submissions">
          {submissions.length === 0 ? (
            <EmptyState icon={FileCheck2} title="No submissions yet" />
          ) : (
            <div className="space-y-3">
              {submissions.map((s) => (
                <div key={s._id} className="rounded-lg border border-slate-200 p-3.5 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{s.taskId?.taskCode} · {s.taskId?.title} (v{s.version})</span>
                    <StatusBadge status={s.reviewStatus} />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-zinc-300">{s.completionDescription}</p>
                  <div className="mt-2 flex gap-3 text-xs">
                    {s.githubUrl && (
                      <a href={s.githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline">
                        GitHub <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {s.liveUrl && (
                      <a href={s.liveUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline">
                        Live URL <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  {s.mentorFeedback && <p className="mt-2 text-xs text-slate-500">Feedback: {s.mentorFeedback}</p>}
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      )}

      {tab === 'feedback' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <DashboardCard title="Performance Evaluations">
            {evaluations.length === 0 ? (
              <EmptyState icon={Award} title="No evaluations yet" />
            ) : (
              <div className="space-y-3">
                {evaluations.map((ev) => (
                  <div key={ev._id} className="rounded-lg border border-slate-200 p-3.5 dark:border-zinc-800">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{ev.periodLabel}</span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-500">
                        <Star className="h-3.5 w-3.5" /> {ev.overallScore}/5
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">By {ev.mentorId?.name} · {formatDate(ev.createdAt)}</p>
                    {ev.comments && <p className="mt-2 text-xs text-slate-600 dark:text-zinc-300">{ev.comments}</p>}
                  </div>
                ))}
              </div>
            )}
          </DashboardCard>
          {canEvaluate && (
            <DashboardCard title="Add Evaluation">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  evalMutation.mutate({
                    internshipId,
                    ...evalForm,
                    qualityScore: Number(evalForm.qualityScore),
                    productivityScore: Number(evalForm.productivityScore),
                    communicationScore: Number(evalForm.communicationScore),
                    learningScore: Number(evalForm.learningScore),
                    overallScore: Number(evalForm.overallScore),
                  });
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  required
                  value={evalForm.periodLabel}
                  onChange={(e) => setEvalForm({ ...evalForm, periodLabel: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                />
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ['qualityScore', 'Quality (1-5)'],
                    ['productivityScore', 'Productivity (1-5)'],
                    ['communicationScore', 'Communication (1-5)'],
                    ['learningScore', 'Learning (1-5)'],
                    ['overallScore', 'Overall (1-5)'],
                  ].map(([k, label]) => (
                    <div key={k}>
                      <label className="mb-1 block text-xs text-slate-500">{label}</label>
                      <input
                        type="number"
                        min="1"
                        max="5"
                        value={evalForm[k]}
                        onChange={(e) => setEvalForm({ ...evalForm, [k]: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                      />
                    </div>
                  ))}
                </div>
                <textarea
                  rows={2}
                  placeholder="Comments..."
                  value={evalForm.comments}
                  onChange={(e) => setEvalForm({ ...evalForm, comments: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                />
                <button
                  type="submit"
                  disabled={evalMutation.isPending}
                  className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Save Evaluation
                </button>
              </form>
            </DashboardCard>
          )}
        </div>
      )}

      {tab === 'history' && (
        <DashboardCard title="Activity History">
          {activityLogs.length === 0 ? (
            <EmptyState title="No activity logs recorded" />
          ) : (
            <div className="space-y-2">
              {activityLogs.map((act) => (
                <div key={act._id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs dark:border-zinc-800">
                  <span>
                    <strong className="text-slate-800 dark:text-zinc-200">{act.actorName || 'System'}</strong> · {act.action}
                  </span>
                  <span className="text-slate-400">{new Date(act.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      )}
    </div>
  );
};
