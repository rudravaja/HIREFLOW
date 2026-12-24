import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Paperclip,
  Send,
  Play,
  RotateCcw,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { FormModal } from '../../components/common/FormModal';

export const InternTaskDetailPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const isIntern = user?.role === 'intern';
  const canReview = user?.role === 'admin' || user?.role === 'mentor';

  // Progress update form
  const [workCompleted, setWorkCompleted] = useState('');
  const [progressPercent, setProgressPercent] = useState(50);
  const [timeSpentHours, setTimeSpentHours] = useState(2);
  const [challenges, setChallenges] = useState('');
  const [nextSteps, setNextSteps] = useState('');

  // Submission form
  const [completionDescription, setCompletionDescription] = useState('');
  const [workSummary, setWorkSummary] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [liveUrl, setLiveUrl] = useState('');
  const [comments, setComments] = useState('');
  const [subFiles, setSubFiles] = useState([]);

  // Review modal
  const [reviewSub, setReviewSub] = useState(null);
  const [decision, setDecision] = useState('Approved');
  const [mentorFeedback, setMentorFeedback] = useState('');
  const [improvementSuggestions, setImprovementSuggestions] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['intern-task-detail', id],
    queryFn: async () => (await api.get(`/intern-portal/tasks/${id}`)).data.data,
  });

  const statusMutation = useMutation({
    mutationFn: (status) => api.patch(`/intern-portal/tasks/${id}/intern-status`, { status }),
    onSuccess: () => {
      toast.success('Task status updated');
      queryClient.invalidateQueries({ queryKey: ['intern-task-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['intern-tasks'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const progressMutation = useMutation({
    mutationFn: () =>
      api.post(`/intern-portal/tasks/${id}/progress`, {
        workCompleted,
        progressPercent: Number(progressPercent),
        timeSpentHours: Number(timeSpentHours),
        challenges,
        nextSteps,
      }),
    onSuccess: () => {
      toast.success('Progress update logged');
      setWorkCompleted('');
      setChallenges('');
      setNextSteps('');
      queryClient.invalidateQueries({ queryKey: ['intern-task-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['intern-tasks'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append('completionDescription', completionDescription);
      fd.append('workSummary', workSummary);
      fd.append('githubUrl', githubUrl);
      fd.append('liveUrl', liveUrl);
      fd.append('comments', comments);
      subFiles.forEach((f) => fd.append('attachments', f));
      return (
        await api.post(`/intern-portal/tasks/${id}/submissions`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      ).data;
    },
    onSuccess: () => {
      toast.success('Task submitted for mentor review');
      setCompletionDescription('');
      setWorkSummary('');
      setGithubUrl('');
      setLiveUrl('');
      setComments('');
      setSubFiles([]);
      queryClient.invalidateQueries({ queryKey: ['intern-task-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['intern-tasks'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const reviewMutation = useMutation({
    mutationFn: () =>
      api.post(`/intern-portal/submissions/${reviewSub._id}/review`, {
        decision,
        markCompleted: true,
        mentorFeedback,
        improvementSuggestions,
      }),
    onSuccess: () => {
      toast.success(`Submission ${decision.toLowerCase()}`);
      setReviewSub(null);
      setMentorFeedback('');
      setImprovementSuggestions('');
      queryClient.invalidateQueries({ queryKey: ['intern-task-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['intern-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const handleOpenAttachment = async (url, filename) => {
    if (url.startsWith('http')) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      const res = await api.get(url.replace(/^\/api/, ''), { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename || 'attachment';
      a.click();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to download attachment'));
    }
  };

  if (isLoading) return <LoadingSkeleton rows={8} />;
  const task = data?.task;
  if (!task) return null;

  const progressUpdates = data?.progressUpdates || [];
  const submissions = data?.submissions || [];
  const isFinal = ['Approved', 'Completed'].includes(task.status);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${task.taskCode} — ${task.title}`}
        subtitle={`Assigned to ${task.internId?.name} · Mentor: ${task.mentorId?.name} · Due ${new Date(task.dueDate).toLocaleDateString()}`}
        breadcrumbs={[
          { label: 'Tasks', to: '/intern-tasks' },
          { label: task.taskCode },
        ]}
        actions={
          isIntern &&
          !isFinal && (
            <div className="flex gap-2">
              {task.status === 'Assigned' && (
                <button
                  type="button"
                  onClick={() => statusMutation.mutate('Accepted')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 dark:border-[#818CF8]/30 dark:bg-[#818CF8]/15 dark:text-[#818CF8]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Accept Task
                </button>
              )}
              {['Assigned', 'Accepted', 'Revision Requested'].includes(task.status) && (
                <button
                  type="button"
                  onClick={() => statusMutation.mutate('In Progress')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <Play className="h-3.5 w-3.5" /> Start Working
                </button>
              )}
            </div>
          )
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Task Specification */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={task.priority} />
              <div className="flex items-center gap-1.5">
                {task.isOverdue && <StatusBadge status="Overdue" />}
                <StatusBadge status={task.status} />
              </div>
            </div>

            <div className="mb-4">
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-slate-500 dark:text-[#A1A1AA]">Progress</span>
                <span className="font-semibold tabular-nums">{task.progressPercent || 0}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#18181B]">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all dark:bg-[#818CF8]"
                  style={{ width: `${task.progressPercent || 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-[#A1A1AA]">
              <div>
                <p className="font-semibold text-slate-900 dark:text-[#F1F5F9]">Description</p>
                <p className="mt-1 whitespace-pre-line">{task.description}</p>
              </div>
              {task.instructions && (
                <div>
                  <p className="font-semibold text-slate-900 dark:text-[#F1F5F9]">Instructions</p>
                  <p className="mt-1 whitespace-pre-line">{task.instructions}</p>
                </div>
              )}
              {task.expectedDeliverables && (
                <div>
                  <p className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    Expected Deliverables
                  </p>
                  <p className="mt-1 whitespace-pre-line">{task.expectedDeliverables}</p>
                </div>
              )}
              <div className="flex items-center gap-2 pt-1">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>Est. {task.estimatedHours} hrs · Recurrence: {task.recurrence}</span>
              </div>

              {task.referenceLinks?.length > 0 && (
                <div className="pt-2">
                  <p className="mb-1 font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    Reference Links
                  </p>
                  <div className="space-y-1">
                    {task.referenceLinks.map((lnk, idx) => (
                      <a
                        key={idx}
                        href={lnk}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-indigo-600 hover:underline dark:text-[#818CF8]"
                      >
                        <ExternalLink className="h-3 w-3" /> {lnk}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {task.attachments?.length > 0 && (
                <div className="pt-2">
                  <p className="mb-1 font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    Attachments
                  </p>
                  <div className="space-y-1.5">
                    {task.attachments.map((att, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleOpenAttachment(att.url, att.originalName)}
                        className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50 dark:border-[#27272A] dark:hover:bg-[#18181B]"
                      >
                        <Paperclip className="h-3.5 w-3.5 text-indigo-500" />
                        <span className="truncate">{att.originalName}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Progress Updates & Submissions */}
        <div className="space-y-6 lg:col-span-2">
          {/* Intern Daily Progress Update Form */}
          {isIntern && !isFinal && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
              <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Log Daily Task Progress
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <textarea
                    rows={2}
                    value={workCompleted}
                    onChange={(e) => setWorkCompleted(e.target.value)}
                    placeholder="What did you complete today?"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Progress ({progressPercent}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={progressPercent}
                    onChange={(e) => setProgressPercent(e.target.value)}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Time Spent (Hours)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={timeSpentHours}
                    onChange={(e) => setTimeSpentHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                </div>
                <input
                  value={challenges}
                  onChange={(e) => setChallenges(e.target.value)}
                  placeholder="Challenges faced (optional)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                />
                <input
                  value={nextSteps}
                  onChange={(e) => setNextSteps(e.target.value)}
                  placeholder="Next steps (optional)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                />
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  disabled={!workCompleted.trim() || progressMutation.isPending}
                  onClick={() => progressMutation.mutate()}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {progressMutation.isPending ? 'Saving...' : 'Save Progress Update'}
                </button>
              </div>
            </div>
          )}

          {/* Intern Final Submission Form */}
          {isIntern && !isFinal && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
              <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {task.status === 'Revision Requested' ? 'Resubmit Completed Work' : 'Submit Completed Work'}
              </h2>
              <div className="space-y-3">
                <textarea
                  rows={2}
                  value={completionDescription}
                  onChange={(e) => setCompletionDescription(e.target.value)}
                  placeholder="Completion description * (explain what you built/delivered)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="GitHub Repository URL (optional)"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                  <input
                    value={liveUrl}
                    onChange={(e) => setLiveUrl(e.target.value)}
                    placeholder="Live Demo / Project URL (optional)"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                </div>
                <input
                  type="file"
                  multiple
                  onChange={(e) => setSubFiles(Array.from(e.target.files || []).slice(0, 5))}
                  className="text-xs text-slate-500"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!completionDescription.trim() || submitMutation.isPending}
                    onClick={() => submitMutation.mutate()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {submitMutation.isPending ? 'Submitting...' : 'Submit for Review'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Submission History & Mentor Review */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Submission History ({submissions.length})
            </h2>
            {submissions.length === 0 ? (
              <p className="text-xs text-slate-400">No submissions uploaded yet.</p>
            ) : (
              <div className="space-y-3">
                {submissions.map((sub) => (
                  <div
                    key={sub._id}
                    className="rounded-lg border border-slate-200/80 p-4 text-xs dark:border-[#27272A] dark:bg-[#18181B]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                        Version {sub.version} · {new Date(sub.createdAt).toLocaleString()}
                      </span>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={sub.reviewStatus === 'Pending Review' ? 'Submitted for Review' : sub.reviewStatus} />
                        {canReview && sub.reviewStatus === 'Pending Review' && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewSub(sub);
                              setDecision('Approved');
                            }}
                            className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                          >
                            Review
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 text-slate-700 dark:text-[#E4E4E7]">{sub.completionDescription}</p>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {sub.githubUrl && (
                        <a href={sub.githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-[#818CF8]">
                          <ExternalLink className="h-3 w-3" /> GitHub
                        </a>
                      )}
                      {sub.liveUrl && (
                        <a href={sub.liveUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-[#818CF8]">
                          <ExternalLink className="h-3 w-3" /> Live Demo
                        </a>
                      )}
                      {sub.attachments?.map((att, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => handleOpenAttachment(att.url, att.originalName)}
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-[#818CF8]"
                        >
                          <Paperclip className="h-3 w-3" /> {att.originalName}
                        </button>
                      ))}
                    </div>
                    {sub.mentorFeedback && (
                      <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-2.5 dark:border-[#27272A] dark:bg-[#121215]">
                        <p className="font-semibold text-slate-800 dark:text-[#F1F5F9]">
                          Mentor Feedback ({sub.reviewedBy?.name || 'Mentor'}):
                        </p>
                        <p className="mt-0.5 text-slate-600 dark:text-[#A1A1AA]">{sub.mentorFeedback}</p>
                        {sub.improvementSuggestions && (
                          <p className="mt-1 text-amber-600 dark:text-[#FBBF24]">
                            Suggestions: {sub.improvementSuggestions}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Daily Progress History */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Daily Progress History ({progressUpdates.length})
            </h2>
            {progressUpdates.length === 0 ? (
              <p className="text-xs text-slate-400">No progress updates logged yet.</p>
            ) : (
              <div className="space-y-2.5">
                {progressUpdates.map((u) => (
                  <div key={u._id} className="rounded-lg border border-slate-200/70 p-3 text-xs dark:border-[#27272A]">
                    <div className="flex items-center justify-between font-medium text-slate-900 dark:text-[#F1F5F9]">
                      <span>{u.progressPercent}% Complete · {u.timeSpentHours}h spent</span>
                      <span className="text-slate-400">{new Date(u.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-[#A1A1AA]">{u.workCompleted}</p>
                    {u.challenges && <p className="mt-1 text-rose-500">Challenges: {u.challenges}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mentor Review Modal */}
      <FormModal
        open={Boolean(reviewSub)}
        onClose={() => setReviewSub(null)}
        title={`Review Submission v${reviewSub?.version || 1}`}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDecision('Approved')}
              className={`flex items-center justify-center gap-1.5 rounded-lg border py-2.5 text-xs font-medium ${
                decision === 'Approved'
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]'
                  : 'border-slate-200 dark:border-[#27272A]'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" /> Approve &amp; Complete
            </button>
            <button
              type="button"
              onClick={() => setDecision('Revision Requested')}
              className={`flex items-center justify-center gap-1.5 rounded-lg border py-2.5 text-xs font-medium ${
                decision === 'Revision Requested'
                  ? 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-[#FB7185]/15 dark:text-[#FB7185]'
                  : 'border-slate-200 dark:border-[#27272A]'
              }`}
            >
              <RotateCcw className="h-4 w-4" /> Request Revisions
            </button>
          </div>
          <textarea
            rows={3}
            value={mentorFeedback}
            onChange={(e) => setMentorFeedback(e.target.value)}
            placeholder="Detailed mentor feedback *"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
          />
          <textarea
            rows={2}
            value={improvementSuggestions}
            onChange={(e) => setImprovementSuggestions(e.target.value)}
            placeholder="Learning / improvement suggestions (optional)"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReviewSub(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium dark:border-[#27272A]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!mentorFeedback.trim() || reviewMutation.isPending}
              onClick={() => reviewMutation.mutate()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {reviewMutation.isPending ? 'Saving...' : 'Submit Review'}
            </button>
          </div>
        </div>
      </FormModal>
    </div>
  );
};
