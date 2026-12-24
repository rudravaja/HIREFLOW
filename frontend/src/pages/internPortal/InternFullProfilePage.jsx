import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowLeft,
  User,
  Briefcase,
  ClipboardList,
  BookOpen,
  FileCheck2,
  CalendarCheck,
  Award,
  CheckCircle2,
  Clock,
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
  });

  const evalMutation = useMutation({
    mutationFn: async (payload) => api.post('/intern-portal/evaluations', payload),
    onSuccess: () => {
      toast.success('Performance evaluation saved');
      queryClient.invalidateQueries({ queryKey: ['intern-full-profile', internshipId] });
      setEvalForm((prev) => ({ ...prev, strengths: '', areasForImprovement: '', comments: '' }));
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Intern 360° Profile" subtitle="Loading complete internship record..." />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  const internship = data?.internship;
  if (!internship) {
    return <EmptyState icon={User} title="Internship not found" description="Unable to load intern profile." />;
  }

  const tasks = data?.tasks || [];
  const progressUpdates = data?.progressUpdates || [];
  const submissions = data?.submissions || [];
  const dailyLogs = data?.dailyLogs || [];
  const attendance = data?.attendance || [];
  const evaluations = data?.evaluations || [];
  const a = data?.analytics || {};
  const canEvaluate = ['admin', 'mentor'].includes(user?.role);

  const tabs = [
    { id: 'overview', label: 'Overview & Analytics' },
    { id: 'tasks', label: `Tasks (${tasks.length})` },
    { id: 'logs', label: `Daily Blogs (${dailyLogs.length})` },
    { id: 'submissions', label: `Submissions (${submissions.length})` },
    { id: 'attendance', label: `Attendance (${attendance.length})` },
    { id: 'evaluations', label: `Evaluations (${evaluations.length})` },
  ];

  const handleEvalSubmit = (e) => {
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
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={internship.candidateId?.fullName || 'Intern Profile'}
        subtitle={`${internship.internshipCode} · ${internship.positionId?.title || 'Intern'} · ${internship.departmentId?.name || ''}`}
        actions={
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
        }
      />

      {/* Top Info Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#27272A] dark:bg-[#121215]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Intern Details</span>
            <StatusBadge status={internship.status} />
          </div>
          <p className="mt-2 font-semibold text-slate-900 dark:text-zinc-100">{internship.candidateId?.fullName}</p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">{internship.candidateId?.email}</p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">{internship.candidateId?.phone || 'No phone'}</p>
          <p className="mt-2 text-xs text-slate-600 dark:text-zinc-300">
            {internship.candidateId?.college ? `${internship.candidateId.college} · ` : ''}
            {internship.candidateId?.education || ''}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#27272A] dark:bg-[#121215]">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Assignment & Mentor</span>
          <p className="mt-2 font-semibold text-slate-900 dark:text-zinc-100">
            Mentor: {internship.mentorId?.name || 'Unassigned'}
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">{internship.mentorId?.email || ''}</p>
          <p className="mt-2 text-xs text-slate-600 dark:text-zinc-300">
            Period: {formatDate(internship.startDate)} – {formatDate(internship.endDate)}
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Login Account: {internship.internUserId?.email || 'Not linked'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#27272A] dark:bg-[#121215]">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Performance Summary</span>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div>
              <p className="text-slate-500 dark:text-zinc-400">Completion</p>
              <p className="text-base font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">{a.completionRate ?? 0}%</p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-zinc-400">On-Time Rate</p>
              <p className="text-base font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">{a.onTimeRate ?? 0}%</p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-zinc-400">Attendance</p>
              <p className="text-base font-semibold text-sky-600 dark:text-sky-400 tabular-nums">{a.attendanceRate ?? 0}%</p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-zinc-400">Hours Logged</p>
              <p className="text-base font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">{a.totalTimeLogged ?? 0}h</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-[#27272A]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === t.id
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <DashboardCard title="Skills & Technologies Learned" subtitle="Extracted from daily work logs and candidate profile">
            <div className="flex flex-wrap gap-2">
              {(a.technologiesLearned || []).length === 0 && (internship.candidateId?.skills || []).length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-zinc-400">No technologies recorded yet.</p>
              ) : (
                Array.from(new Set([...(a.technologiesLearned || []), ...(internship.candidateId?.skills || [])])).map((tech) => (
                  <span
                    key={tech}
                    className="rounded-full bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-400"
                  >
                    {tech}
                  </span>
                ))
              )}
            </div>
          </DashboardCard>

          <DashboardCard title="Recent Daily Progress Updates" subtitle="Latest task-level progress entries">
            {progressUpdates.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400">No progress updates yet.</p>
            ) : (
              <div className="space-y-3">
                {progressUpdates.slice(0, 5).map((u) => (
                  <div key={u._id} className="rounded-lg border border-slate-200 p-3 dark:border-zinc-800">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-zinc-200">
                        {u.taskId?.taskCode} · {u.taskId?.title}
                      </span>
                      <span className="font-semibold text-indigo-500 tabular-nums">{u.progressPercent}%</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">{u.workCompleted}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{formatDate(u.createdAt)} · {u.timeSpentHours}h</p>
                  </div>
                ))}
              </div>
            )}
          </DashboardCard>
        </div>
      )}

      {tab === 'tasks' && (
        <DashboardCard title="Assigned Tasks" subtitle="All tasks assigned during this internship">
          {tasks.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No tasks assigned" description="No tasks have been assigned to this intern yet." />
          ) : (
            <div className="space-y-3">
              {tasks.map((t) => (
                <div
                  key={t._id}
                  onClick={() => navigate(`/intern-tasks/${t._id}`)}
                  className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5 transition hover:border-indigo-500/40 dark:border-zinc-800 dark:hover:border-indigo-500/40"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-400">{t.taskCode}</span>
                      <span className="font-medium text-slate-900 dark:text-zinc-100">{t.title}</span>
                      {t.isOverdue && (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                          <AlertTriangle className="h-3 w-3" /> Overdue
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                      Due {formatDate(t.dueDate)} · Progress {t.progressPercent}% · Mentor: {t.mentorId?.name || '—'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={t.priority} />
                    <StatusBadge status={t.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      )}

      {tab === 'logs' && (
        <DashboardCard title="Daily Work Blogs" subtitle="Internship journal entries">
          {dailyLogs.length === 0 ? (
            <EmptyState icon={BookOpen} title="No daily logs" description="No work logs submitted yet." />
          ) : (
            <div className="space-y-4">
              {dailyLogs.map((l) => (
                <div key={l._id} className="rounded-lg border border-slate-200 p-4 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      {l.reportDate} · {l.timeSpentHours}h
                    </span>
                    <StatusBadge status={l.status} />
                  </div>
                  <p className="mt-2 text-sm text-slate-700 dark:text-zinc-300">{l.workSummary}</p>
                  {l.newThingsLearned && (
                    <p className="mt-2 text-xs text-slate-600 dark:text-zinc-400">
                      <strong className="text-slate-800 dark:text-zinc-200">Learned:</strong> {l.newThingsLearned}
                    </p>
                  )}
                  {l.mentorComment && (
                    <p className="mt-2 rounded bg-indigo-500/10 p-2 text-xs text-indigo-700 dark:text-indigo-300">
                      <strong>Mentor Comment ({l.reviewedBy?.name || 'Mentor'}):</strong> {l.mentorComment}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      )}

      {tab === 'submissions' && (
        <DashboardCard title="Task Submissions" subtitle="Complete versioned submission history">
          {submissions.length === 0 ? (
            <EmptyState icon={FileCheck2} title="No submissions" description="No task work has been submitted yet." />
          ) : (
            <div className="space-y-3">
              {submissions.map((s) => (
                <div key={s._id} className="rounded-lg border border-slate-200 p-4 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-medium text-slate-900 dark:text-zinc-100">
                        {s.taskId?.taskCode} · {s.taskId?.title} (v{s.version})
                      </span>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">{formatDate(s.createdAt)}</p>
                    </div>
                    <StatusBadge status={s.reviewStatus} />
                  </div>
                  <p className="mt-2 text-sm text-slate-700 dark:text-zinc-300">{s.completionDescription}</p>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs">
                    {s.githubUrl && (
                      <a href={s.githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400">
                        GitHub Repo <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {s.liveUrl && (
                      <a href={s.liveUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400">
                        Live Demo <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  {s.mentorFeedback && (
                    <p className="mt-2 rounded bg-slate-100 p-2 text-xs text-slate-700 dark:bg-zinc-900 dark:text-zinc-300">
                      <strong>Feedback:</strong> {s.mentorFeedback}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      )}

      {tab === 'attendance' && (
        <DashboardCard title="Attendance & Consistency" subtitle="Daily attendance records">
          {attendance.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No attendance records" description="No attendance has been marked yet." />
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {attendance.map((att) => (
                <div key={att._id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-zinc-800">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-zinc-100 tabular-nums">{att.date}</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {att.checkInTime ? `In: ${att.checkInTime}` : 'No check-in'}
                      {att.checkOutTime ? ` · Out: ${att.checkOutTime}` : ''}
                    </p>
                  </div>
                  <StatusBadge status={att.status} />
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      )}

      {tab === 'evaluations' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <DashboardCard title="Performance Evaluations" subtitle="Periodic mentor and admin evaluations">
            {evaluations.length === 0 ? (
              <EmptyState icon={Award} title="No evaluations yet" description="Submit a periodic evaluation to record performance scores." />
            ) : (
              <div className="space-y-4">
                {evaluations.map((ev) => (
                  <div key={ev._id} className="rounded-lg border border-slate-200 p-4 dark:border-zinc-800">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">{ev.periodLabel}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                        <Star className="h-3.5 w-3.5" /> {ev.overallScore} / 5
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                      By {ev.mentorId?.name || 'Mentor'} · {formatDate(ev.createdAt)}
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-zinc-300">
                      <span>Quality: {ev.qualityScore}/5</span>
                      <span>Productivity: {ev.productivityScore}/5</span>
                      <span>Communication: {ev.communicationScore}/5</span>
                      <span>Learning: {ev.learningScore}/5</span>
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
            <DashboardCard title="Add Periodic Evaluation" subtitle="Rate intern performance (1–5 scale)">
              <form onSubmit={handleEvalSubmit} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Period Label *</label>
                  <input
                    type="text"
                    required
                    value={evalForm.periodLabel}
                    onChange={(e) => setEvalForm({ ...evalForm, periodLabel: e.target.value })}
                    placeholder="e.g., Week 4 Review / Mid-Term Evaluation"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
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
                        min={1}
                        max={5}
                        required
                        value={evalForm[field]}
                        onChange={(e) => setEvalForm({ ...evalForm, [field]: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Strengths</label>
                  <textarea
                    rows={2}
                    value={evalForm.strengths}
                    onChange={(e) => setEvalForm({ ...evalForm, strengths: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Areas for Improvement</label>
                  <textarea
                    rows={2}
                    value={evalForm.areasForImprovement}
                    onChange={(e) => setEvalForm({ ...evalForm, areasForImprovement: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Overall Comments</label>
                  <textarea
                    rows={2}
                    value={evalForm.comments}
                    onChange={(e) => setEvalForm({ ...evalForm, comments: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={evalMutation.isPending}
                  className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {evalMutation.isPending ? 'Saving...' : 'Save Evaluation'}
                </button>
              </form>
            </DashboardCard>
          )}
        </div>
      )}
    </div>
  );
};
