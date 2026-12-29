import { useState } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ExternalLink,
  Paperclip,
  Send,
  CheckCircle2,
  RotateCcw,
  MessageSquare,
  Pencil,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Select } from '../../components/common/Select';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { InternTaskDetailView } from './InternTaskDetailView';
import { EditTaskModal } from './EditTaskModal';

const formatExternalUrl = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return '#';
  if (/^(javascript|data|vbscript):/i.test(s)) return '#';
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
};

const getAttachmentHref = (att) => {
  if (!att?.url) return '#';
  if (att.url.startsWith('/api/')) return att.url;
  const params = new URLSearchParams();
  if (att.publicId) params.set('publicId', att.publicId);
  params.set('url', att.url);
  if (att.name) params.set('name', att.name);
  if (att.mimeType) params.set('mimeType', att.mimeType);
  return `/api/intern-portal/attachments/view?${params.toString()}`;
};

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const InternTaskDetailPage = () => {
  const { id } = useParams();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const portalRole = pathname.startsWith('/intern-management/mentor')
    ? 'mentor'
    : pathname.startsWith('/intern-management/guide')
    ? 'guide'
    : pathname.startsWith('/intern-management/intern')
    ? 'intern'
    : user?.role;
  const isIntern = portalRole === 'intern';
  const canReview = ['mentor', 'admin'].includes(portalRole);
  const canEdit = ['mentor', 'guide', 'admin'].includes(portalRole);
  const [editOpen, setEditOpen] = useState(false);

  const [progressForm, setProgressForm] = useState({
    workCompleted: '',
    progressPercent: 50,
    timeSpentHours: 2,
    challengesFaced: '',
    nextSteps: '',
    hasBlocker: false,
  });
  const [progressFiles, setProgressFiles] = useState([]);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const [submitForm, setSubmitForm] = useState({
    completionDescription: '',
    workSummary: '',
    githubUrl: '',
    liveUrl: '',
    comments: '',
  });
  const [submitFiles, setSubmitFiles] = useState([]);

  const [reviewForm, setReviewForm] = useState({
    decision: 'Approved',
    mentorFeedback: '',
    improvementSuggestions: '',
    markCompleted: true,
  });

  const [commentText, setCommentText] = useState('');
  const [isBlocker, setIsBlocker] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['intern-task-detail', id],
    queryFn: async () => (await api.get(`/intern-portal/tasks/${id}`)).data.data,
    refetchInterval: 15000,
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['intern-task-detail', id] });
    queryClient.invalidateQueries({ queryKey: ['intern-tasks'] });
    queryClient.invalidateQueries({ queryKey: ['intern-dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
  };

  const internStatusMutation = useMutation({
    mutationFn: (status) => api.patch(`/intern-portal/tasks/${id}/intern-status`, { status }),
    onSuccess: () => {
      toast.success('Task status updated');
      refreshAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const progressMutation = useMutation({
    mutationFn: (fd) => api.post(`/intern-portal/tasks/${id}/progress`, fd),
    onSuccess: () => {
      toast.success('Daily progress recorded');
      setProgressForm({ workCompleted: '', progressPercent: 50, timeSpentHours: 2, challengesFaced: '', nextSteps: '', hasBlocker: false });
      setProgressFiles([]);
      refreshAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const submitMutation = useMutation({
    mutationFn: (fd) => api.post(`/intern-portal/tasks/${id}/submit`, fd),
    onSuccess: () => {
      toast.success('Work submitted for mentor review');
      setSubmitForm({ completionDescription: '', workSummary: '', githubUrl: '', liveUrl: '', comments: '' });
      setSubmitFiles([]);
      refreshAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ submissionId, payload }) => api.post(`/intern-portal/submissions/${submissionId}/review`, payload),
    onSuccess: () => {
      toast.success('Submission review saved');
      setReviewForm({ decision: 'Approved', mentorFeedback: '', improvementSuggestions: '', markCompleted: true });
      refreshAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const commentMutation = useMutation({
    mutationFn: (payload) => api.post(`/intern-portal/tasks/${id}/comments`, payload),
    onSuccess: () => {
      toast.success('Comment posted');
      setCommentText('');
      setIsBlocker(false);
      refreshAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const mentorUpdateMutation = useMutation({
    mutationFn: (payload) => api.patch(`/intern-portal/tasks/${id}`, payload),
    onSuccess: () => {
      toast.success('Task updated');
      refreshAll();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;

  const task = data?.task;
  const progressUpdates = data?.progressUpdates || [];
  const submissions = data?.submissions || [];
  if (!task) return null;

  const pendingSubmission = submissions.find((s) => s.reviewStatus === 'Pending Review');

  const confirmDialog = (
    <ConfirmationDialog
      open={confirmSubmitOpen}
      onClose={() => setConfirmSubmitOpen(false)}
      title="Submit Work for Review"
      description="Are you sure you want to submit this work to your mentor for review?"
      confirmLabel="Submit Work for Review"
      onConfirm={() => {
        setConfirmSubmitOpen(false);
        const fd = new FormData();
        Object.entries(submitForm).forEach(([k, v]) => fd.append(k, v));
        submitFiles.forEach((f) => fd.append('attachments', f));
        submitMutation.mutate(fd);
      }}
    />
  );

  if (isIntern) {
    return (
      <>
        <InternTaskDetailView
          task={task}
          progressUpdates={progressUpdates}
          submissions={submissions}
          progressForm={progressForm}
          setProgressForm={setProgressForm}
          progressFiles={progressFiles}
          setProgressFiles={setProgressFiles}
          submitForm={submitForm}
          setSubmitForm={setSubmitForm}
          submitFiles={submitFiles}
          setSubmitFiles={setSubmitFiles}
          commentText={commentText}
          setCommentText={setCommentText}
          isBlocker={isBlocker}
          setIsBlocker={setIsBlocker}
          internStatusMutation={internStatusMutation}
          progressMutation={progressMutation}
          submitMutation={submitMutation}
          commentMutation={commentMutation}
          onRequestSubmitConfirm={() => setConfirmSubmitOpen(true)}
        />
        {confirmDialog}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${task.taskCode} · ${task.title}`}
        subtitle={`Intern: ${task.internshipId?.candidateId?.fullName || task.internId?.name || '—'} · Mentor: ${task.mentorId?.name || '—'} · Due: ${formatDate(task.dueDate)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={task.status} />
            <StatusBadge status={task.priority} />
            {canEdit && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit Task
              </button>
            )}
            {isIntern && ['Assigned', 'Accepted'].includes(task.status) && (
              <button
                type="button"
                disabled={internStatusMutation.isPending}
                onClick={() => internStatusMutation.mutate('In Progress')}
                className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {internStatusMutation.isPending ? 'Starting...' : 'Start Working'}
              </button>
            )}
          </div>
        }
      />

      {/* Summary & Details */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <DashboardCard title="Task Overview">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <StatusBadge status={task.status} />
              <StatusBadge status={task.priority} />
              {task.isOverdue && (
                <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="h-3.5 w-3.5" /> Overdue
                </span>
              )}
              <span className="ml-auto text-xs font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                Progress: {task.progressPercent || 0}%
              </span>
            </div>
            <p className="whitespace-pre-line text-sm text-slate-700 dark:text-zinc-300">{task.description}</p>
            {task.instructions && (
              <div className="mt-4 rounded-lg bg-slate-50 p-3 dark:bg-[#18181B]">
                <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">Instructions</p>
                <p className="mt-1 whitespace-pre-line text-xs text-slate-600 dark:text-zinc-400">{task.instructions}</p>
              </div>
            )}
            {task.expectedDeliverables && (
              <div className="mt-3 rounded-lg bg-slate-50 p-3 dark:bg-[#18181B]">
                <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">Expected Deliverables</p>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">{task.expectedDeliverables}</p>
              </div>
            )}
            {(task.referenceLinks?.length > 0 || task.attachments?.length > 0) && (
              <div className="mt-4 flex flex-wrap gap-2.5 text-xs">
                {task.referenceLinks?.map((link, i) => (
                  <a
                    key={i}
                    href={formatExternalUrl(link)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200/80 bg-indigo-50/70 px-3 py-1.5 font-medium text-indigo-600 transition hover:bg-indigo-100 hover:text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:border-indigo-400/50 dark:hover:bg-indigo-500/20 dark:hover:text-indigo-200"
                  >
                    Reference {i + 1} <ExternalLink className="h-3 w-3" />
                  </a>
                ))}
                {task.attachments?.map((att, i) => (
                  <a
                    key={i}
                    href={getAttachmentHref(att)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-700 dark:hover:text-white"
                  >
                    <Paperclip className="h-3 w-3" /> {att.name}
                  </a>
                ))}
              </div>
            )}
          </DashboardCard>

          {/* Intern: Daily Progress Update */}
          {isIntern && !['Approved', 'Completed'].includes(task.status) && (
            <DashboardCard title="Update Daily Progress (0–100%)" subtitle="Each update is preserved in history">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData();
                  fd.append('workCompleted', progressForm.workCompleted);
                  fd.append('progressPercent', String(progressForm.progressPercent));
                  fd.append('timeSpentHours', String(progressForm.timeSpentHours));
                  fd.append('challengesFaced', progressForm.challengesFaced);
                  fd.append('nextSteps', progressForm.nextSteps);
                  fd.append('hasBlocker', String(Boolean(progressForm.hasBlocker)));
                  progressFiles.forEach((f) => fd.append('attachments', f));
                  progressMutation.mutate(fd);
                }}
                className="space-y-3"
              >
                <textarea
                  required
                  rows={2}
                  value={progressForm.workCompleted}
                  onChange={(e) => setProgressForm({ ...progressForm, workCompleted: e.target.value })}
                  placeholder="What did you complete today?"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-zinc-400">
                      Progress ({progressForm.progressPercent}%)
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={progressForm.progressPercent}
                      onChange={(e) => setProgressForm({ ...progressForm, progressPercent: e.target.value })}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-zinc-400">Time Spent (Hours)</label>
                    <input
                      type="number"
                      min="0"
                      max="24"
                      step="0.5"
                      value={progressForm.timeSpentHours}
                      onChange={(e) => setProgressForm({ ...progressForm, timeSpentHours: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={progressForm.challengesFaced}
                    onChange={(e) => setProgressForm({ ...progressForm, challengesFaced: e.target.value })}
                    placeholder="Challenges / blockers (optional)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                  <input
                    type="text"
                    value={progressForm.nextSteps}
                    onChange={(e) => setProgressForm({ ...progressForm, nextSteps: e.target.value })}
                    placeholder="Next steps (optional)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-400">
                      <input
                        type="checkbox"
                        checked={progressForm.hasBlocker}
                        onChange={(e) => setProgressForm({ ...progressForm, hasBlocker: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      Flag as blocker
                    </label>
                    <input
                      type="file"
                      multiple
                      onChange={(e) => setProgressFiles(Array.from(e.target.files || []))}
                      className="text-xs text-slate-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={progressMutation.isPending}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {progressMutation.isPending ? 'Saving...' : 'Save Progress'}
                  </button>
                </div>
              </form>
            </DashboardCard>
          )}

          {/* Intern: Submit Work */}
          {isIntern && !['Approved', 'Completed'].includes(task.status) && (
            <DashboardCard title="Submit Completed Work" subtitle="Creates a new versioned submission for mentor review">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setConfirmSubmitOpen(true);
                }}
                className="space-y-3"
              >
                <textarea
                  required
                  rows={2}
                  value={submitForm.completionDescription}
                  onChange={(e) => setSubmitForm({ ...submitForm, completionDescription: e.target.value })}
                  placeholder="Describe your completed deliverables..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="url"
                    value={submitForm.githubUrl}
                    onChange={(e) => setSubmitForm({ ...submitForm, githubUrl: e.target.value })}
                    placeholder="GitHub Repository URL (optional)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                  <input
                    type="url"
                    value={submitForm.liveUrl}
                    onChange={(e) => setSubmitForm({ ...submitForm, liveUrl: e.target.value })}
                    placeholder="Live Demo URL (optional)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="file"
                    multiple
                    onChange={(e) => setSubmitFiles(Array.from(e.target.files || []))}
                    className="text-xs text-slate-500"
                  />
                  <button
                    type="submit"
                    disabled={submitMutation.isPending}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" /> {submitMutation.isPending ? 'Submitting...' : 'Submit for Review'}
                  </button>
                </div>
              </form>
            </DashboardCard>
          )}

          {/* Mentor/Admin Review Box */}
          {canReview && pendingSubmission && (
            <DashboardCard title={`Review Submission v${pendingSubmission.version}`} subtitle="Approve work or request revisions">
              <div className="mb-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-zinc-800 dark:bg-[#18181B]">
                <p className="font-medium text-slate-800 dark:text-zinc-200">
                  {pendingSubmission.completionDescription}
                </p>
                {(pendingSubmission.githubUrl || pendingSubmission.liveUrl || pendingSubmission.attachments?.length > 0) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {pendingSubmission.githubUrl && (
                      <a
                        href={formatExternalUrl(pendingSubmission.githubUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50/70 px-2.5 py-1 font-medium text-indigo-600 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                      >
                        <ExternalLink className="h-3 w-3" /> GitHub Repo
                      </a>
                    )}
                    {pendingSubmission.liveUrl && (
                      <a
                        href={formatExternalUrl(pendingSubmission.liveUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50/70 px-2.5 py-1 font-medium text-indigo-600 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                      >
                        <ExternalLink className="h-3 w-3" /> Live Demo
                      </a>
                    )}
                    {pendingSubmission.attachments?.map((a, idx) => (
                      <a
                        key={idx}
                        href={getAttachmentHref(a)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                      >
                        <Paperclip className="h-3 w-3" /> {a.name}
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  reviewMutation.mutate({ submissionId: pendingSubmission._id, payload: reviewForm });
                }}
                className="space-y-3"
              >
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewForm({ ...reviewForm, decision: 'Approved' })}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                      reviewForm.decision === 'Approved'
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-200 text-slate-600 dark:border-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewForm({ ...reviewForm, decision: 'Revision Requested' })}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                      reviewForm.decision === 'Revision Requested'
                        ? 'bg-rose-600 text-white'
                        : 'border border-slate-200 text-slate-600 dark:border-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Request Revision
                  </button>
                </div>
                <textarea
                  required
                  rows={2}
                  value={reviewForm.mentorFeedback}
                  onChange={(e) => setReviewForm({ ...reviewForm, mentorFeedback: e.target.value })}
                  placeholder="Provide detailed feedback..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                />
                <input
                  type="text"
                  value={reviewForm.improvementSuggestions}
                  onChange={(e) => setReviewForm({ ...reviewForm, improvementSuggestions: e.target.value })}
                  placeholder="Improvement suggestions (optional)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={reviewMutation.isPending}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {reviewMutation.isPending ? 'Saving...' : 'Submit Review'}
                  </button>
                </div>
              </form>
            </DashboardCard>
          )}

          {/* Submission History */}
          <DashboardCard title={`Submission History (${submissions.length})`}>
            {submissions.length === 0 ? (
              <p className="text-xs text-slate-500">No submissions yet.</p>
            ) : (
              <div className="space-y-3">
                {submissions.map((s) => (
                  <div key={s._id} className="rounded-lg border border-slate-200 p-3 dark:border-zinc-800">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                        Version {s.version} · {formatDate(s.createdAt)}
                      </span>
                      <StatusBadge status={s.reviewStatus} />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-700 dark:text-zinc-300">{s.completionDescription}</p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {s.githubUrl && (
                        <a
                          href={formatExternalUrl(s.githubUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50/70 px-2 py-1 text-indigo-600 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                        >
                          <ExternalLink className="h-3 w-3" /> GitHub Repo
                        </a>
                      )}
                      {s.liveUrl && (
                        <a
                          href={formatExternalUrl(s.liveUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50/70 px-2 py-1 text-indigo-600 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                        >
                          <ExternalLink className="h-3 w-3" /> Live Demo
                        </a>
                      )}
                      {s.attachments?.map((a, idx) => (
                        <a
                          key={idx}
                          href={getAttachmentHref(a)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                        >
                          <Paperclip className="h-3 w-3" /> {a.name}
                        </a>
                      ))}
                    </div>
                    {s.attachments?.some((a) => /\.(png|jpe?g|webp|gif)$/i.test(a.name || '') || a.mimeType?.startsWith('image/')) && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {s.attachments
                          .filter((a) => /\.(png|jpe?g|webp|gif)$/i.test(a.name || '') || a.mimeType?.startsWith('image/'))
                          .map((a, idx) => (
                            <a key={idx} href={getAttachmentHref(a)} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-slate-200 dark:border-zinc-700">
                              <img src={getAttachmentHref(a)} alt={a.name} className="h-20 w-28 object-cover transition hover:opacity-90" />
                            </a>
                          ))}
                      </div>
                    )}
                    {s.mentorFeedback && (
                      <p className="mt-2 rounded bg-slate-100 p-2 text-xs text-slate-700 dark:bg-zinc-900 dark:text-zinc-300">
                        <strong>Feedback ({s.reviewedBy?.name || 'Mentor'}):</strong> {s.mentorFeedback}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </DashboardCard>
        </div>

        {/* Right Sidebar: Metadata, Mentor Controls, Progress History & Comments */}
        <div className="space-y-4">
          <DashboardCard title="Schedule & Metadata">
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Department</dt>
                <dd className="font-medium">{task.departmentId?.name || '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Priority</dt>
                <dd><StatusBadge status={task.priority} /></dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Assigned Date</dt>
                <dd className="font-medium tabular-nums">{formatDate(task.createdAt)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Start Date</dt>
                <dd className="font-medium tabular-nums">{formatDate(task.startDate)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Due Date</dt>
                <dd className="font-medium tabular-nums">{formatDate(task.dueDate)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Estimated Hours</dt>
                <dd className="font-medium tabular-nums">{task.estimatedHours}h</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Recurrence</dt>
                <dd className="font-medium">{task.recurrence}</dd>
              </div>
            </dl>
            {canReview && (
              <div className="mt-4 border-t border-slate-200 pt-3 dark:border-zinc-800">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-zinc-400">Change Priority</label>
                <Select
                  value={task.priority}
                  onChange={(val) => mentorUpdateMutation.mutate({ priority: val })}
                  options={[
                    { value: 'Low', label: 'Low' },
                    { value: 'Medium', label: 'Medium' },
                    { value: 'High', label: 'High' },
                    { value: 'Critical', label: 'Critical' },
                  ]}
                />
              </div>
            )}
          </DashboardCard>

          <DashboardCard title={`Progress History (${progressUpdates.length})`}>
            {progressUpdates.length === 0 ? (
              <p className="text-xs text-slate-500">No progress updates yet.</p>
            ) : (
              <div className="space-y-2.5">
                {progressUpdates.map((u) => (
                  <div key={u._id} className="rounded-lg border border-slate-200 p-2.5 text-xs dark:border-zinc-800">
                    <div className="flex justify-between font-semibold">
                      <span className="text-indigo-600 dark:text-indigo-400">{u.progressPercent}%</span>
                      <span className="text-slate-400">{u.timeSpentHours}h · {formatDate(u.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-slate-700 dark:text-zinc-300">{u.workCompleted}</p>
                    {u.challengesFaced && <p className="mt-1 text-rose-500">Blocker: {u.challengesFaced}</p>}
                    {u.nextSteps && (
                      <p className="mt-1 text-slate-500 dark:text-zinc-400">Next: {u.nextSteps}</p>
                    )}
                    {u.attachments?.length > 0 && (
                      <div className="mt-2 space-y-2">
                        <div className="flex flex-wrap gap-2">
                          {u.attachments.map((att, aIdx) => (
                            <a
                              key={aIdx}
                              href={getAttachmentHref(att)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                            >
                              <Paperclip className="h-3 w-3" /> {att.name}
                            </a>
                          ))}
                        </div>
                        {u.attachments.some((att) => /\.(png|jpe?g|webp|gif)$/i.test(att.name || '') || att.mimeType?.startsWith('image/')) && (
                          <div className="flex flex-wrap gap-2">
                            {u.attachments
                              .filter((att) => /\.(png|jpe?g|webp|gif)$/i.test(att.name || '') || att.mimeType?.startsWith('image/'))
                              .map((att, aIdx) => (
                                <a key={aIdx} href={getAttachmentHref(att)} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-slate-200 dark:border-zinc-700">
                                  <img src={getAttachmentHref(att)} alt={att.name} className="h-16 w-24 object-cover transition hover:opacity-90" />
                                </a>
                              ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </DashboardCard>

          <DashboardCard title={`Comments & Blockers (${task.comments?.length || 0})`}>
            <div className="space-y-2.5">
              {(task.comments || []).map((c, idx) => (
                <div key={idx} className="rounded-lg bg-slate-50 p-2.5 text-xs dark:bg-[#18181B]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800 dark:text-zinc-200">
                      {c.authorName} ({c.authorRole})
                    </span>
                    {c.isBlocker && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                        Blocker
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-zinc-400">{c.message}</p>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!commentText.trim()) return;
                commentMutation.mutate({ message: commentText, isBlocker });
              }}
              className="mt-3 space-y-2"
            >
              <textarea
                rows={2}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment or ask for assistance..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
              <div className="flex items-center justify-between">
                {isIntern ? (
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-400">
                    <input type="checkbox" checked={isBlocker} onChange={(e) => setIsBlocker(e.target.checked)} />
                    Report blocker
                  </label>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={commentMutation.isPending}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <MessageSquare className="h-3 w-3" /> Post
                </button>
              </div>
            </form>
          </DashboardCard>
        </div>
      </div>

      {canEdit && (
        <EditTaskModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          task={task}
          onSuccess={refreshAll}
        />
      )}

      {confirmDialog}
    </div>
  );
};
