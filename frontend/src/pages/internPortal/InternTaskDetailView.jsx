import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Paperclip,
  Send,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Play,
  CheckCircle2,
  RotateCcw,
  Upload,
  Clock,
} from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : '—';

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

const formatDateTime = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${dt.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })} • ${dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
};

const friendlyStatus = (status) => {
  if (status === 'Submitted for Review' || status === 'Resubmitted') return 'Submitted';
  if (status === 'Revision Requested') return 'Changes Requested';
  if (status === 'Approved') return 'Completed';
  if (status === 'Accepted') return 'In Progress';
  return status;
};

const friendlyReviewStatus = (status) => {
  if (status === 'Revision Requested') return 'Changes Requested';
  return status;
};

export const InternTaskDetailView = ({
  task,
  progressUpdates = [],
  submissions = [],
  progressForm,
  setProgressForm,
  progressFiles,
  setProgressFiles,
  submitForm,
  setSubmitForm,
  submitFiles,
  setSubmitFiles,
  commentText,
  setCommentText,
  isBlocker,
  setIsBlocker,
  internStatusMutation,
  progressMutation,
  submitMutation,
  commentMutation,
  onRequestSubmitConfirm,
}) => {
  const [showPreviousUpdates, setShowPreviousUpdates] = useState(false);
  const [showSubmittedWork, setShowSubmittedWork] = useState(true);
  const submitSectionRef = useRef(null);

  const displayStatus = friendlyStatus(task.status);
  const isCompleted = ['Approved', 'Completed'].includes(task.status);
  const isChangesRequested = task.status === 'Revision Requested';
  const progressPct = task.progressPercent || 0;

  const latestRevision = submissions.find((s) => s.reviewStatus === 'Revision Requested');
  const latestFeedbackSubmission = submissions.find((s) => s.mentorFeedback);

  const scrollToSubmit = () => {
    submitSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      {/* 1. Clean Task Header */}
      <PageHeader
        title={`${task.taskCode} · ${task.title}`}
        subtitle={`Intern: ${task.internshipId?.candidateId?.fullName || task.internId?.name || '—'} · Mentor: ${task.mentorId?.name || '—'} · Due: ${formatDate(task.dueDate)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={displayStatus} />
            <StatusBadge status={task.priority} />
            {task.isOverdue && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                <Clock className="h-3 w-3" /> Overdue
              </span>
            )}
            {['Assigned', 'Accepted'].includes(task.status) && (
              <button
                type="button"
                disabled={internStatusMutation.isPending}
                onClick={() => internStatusMutation.mutate('In Progress')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {internStatusMutation.isPending ? 'Starting...' : 'Start Working'}
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* MAIN CONTENT – LEFT COLUMN */}
        <div className="space-y-5 lg:col-span-2">
          {/* Changes Requested Banner (Phase 5) */}
          {isChangesRequested && latestRevision && (
            <section className="rounded-2xl border border-amber-300/80 bg-amber-50/70 p-5 dark:border-amber-500/30 dark:bg-amber-500/10">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
                    <RotateCcw className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Changes Requested by Your Mentor
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-300">
                      Your mentor has requested some changes. Update your work and send it again.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={scrollToSubmit}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-700"
                >
                  Update Work
                </button>
              </div>

              <div className="mt-4 space-y-2.5 rounded-xl border border-amber-200/80 bg-white/80 p-4 text-xs dark:border-amber-500/20 dark:bg-[#14141B]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-zinc-400">
                  <span>
                    Reviewed by:{' '}
                    <strong className="text-slate-800 dark:text-zinc-200">
                      {latestRevision.reviewedBy?.name || task.mentorId?.name || 'Mentor'}
                    </strong>
                  </span>
                  <span className="tabular-nums">{formatDate(latestRevision.reviewedAt || latestRevision.updatedAt)}</span>
                </div>
                <div>
                  <p className="font-semibold text-slate-800 dark:text-zinc-200">Mentor&apos;s Comments</p>
                  <p className="mt-0.5 text-slate-700 dark:text-zinc-300">{latestRevision.mentorFeedback}</p>
                </div>
                {latestRevision.improvementSuggestions && (
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-zinc-200">Required Corrections</p>
                    <p className="mt-0.5 text-slate-700 dark:text-zinc-300">{latestRevision.improvementSuggestions}</p>
                  </div>
                )}
                <div className="border-t border-slate-100 pt-2 dark:border-zinc-800">
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Previous Submission (v{latestRevision.version}): {latestRevision.completionDescription}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 1. What You Need to Do */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-[#27272A] dark:bg-[#121215] sm:p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">What You Need to Do</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
              {task.description}
            </p>

            {(task.instructions || task.expectedDeliverables) && (
              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-[#242430]">
                {task.instructions && (
                  <div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                      Instructions from Your Mentor
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                      {task.instructions}
                    </p>
                  </div>
                )}
                {task.expectedDeliverables && (
                  <div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                      What You Need to Submit
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                      {task.expectedDeliverables}
                    </p>
                  </div>
                )}
              </div>
            )}

            {(task.referenceLinks?.length > 0 || task.attachments?.length > 0) && (
              <div className="mt-4 flex flex-wrap gap-2.5 border-t border-slate-100 pt-4 text-xs dark:border-[#242430]">
                {task.referenceLinks?.map((link, i) => (
                  <a
                    key={i}
                    href={formatExternalUrl(link)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200/80 bg-indigo-50/70 px-3 py-1.5 font-medium text-indigo-600 transition hover:bg-indigo-100 hover:text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:border-indigo-400/50 dark:hover:bg-indigo-500/20 dark:hover:text-indigo-200"
                  >
                    Reference Link {i + 1} <ExternalLink className="h-3 w-3" />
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
          </section>

          {/* 2. Update Your Progress */}
          {!isCompleted && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-[#27272A] dark:bg-[#121215] sm:p-6">
              <div className="mb-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Update Your Progress</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A1AA]">
                  Tell your mentor what you worked on today.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData();
                  fd.append('workCompleted', progressForm.workCompleted);
                  fd.append('progressPercent', String(progressForm.progressPercent));
                  fd.append('timeSpentHours', String(progressForm.timeSpentHours));
                  fd.append('challengesFaced', progressForm.challengesFaced);
                  fd.append('nextSteps', progressForm.nextSteps);
                  fd.append('hasBlocker', String(Boolean(progressForm.challengesFaced?.trim())));
                  progressFiles.forEach((f) => fd.append('attachments', f));
                  progressMutation.mutate(fd);
                }}
                className="space-y-4"
              >
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    What did you work on today? <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={progressForm.workCompleted}
                    onChange={(e) => setProgressForm({ ...progressForm, workCompleted: e.target.value })}
                    placeholder="Briefly describe what you completed today..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                        Your Progress
                      </label>
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold tabular-nums text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                        {progressForm.progressPercent}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={progressForm.progressPercent}
                      onChange={(e) => setProgressForm({ ...progressForm, progressPercent: Number(e.target.value) })}
                      className="mt-1.5 w-full accent-[#5B4CE6]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      Time Spent (Hours) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="24"
                      step="0.5"
                      required
                      value={progressForm.timeSpentHours}
                      onChange={(e) => setProgressForm({ ...progressForm, timeSpentHours: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-zinc-400">
                      Any Problems? (Optional)
                    </label>
                    <input
                      type="text"
                      value={progressForm.challengesFaced}
                      onChange={(e) => setProgressForm({ ...progressForm, challengesFaced: e.target.value })}
                      placeholder="Describe any difficulties or blockers"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-zinc-400">
                      What Will You Do Next? (Optional)
                    </label>
                    <input
                      type="text"
                      value={progressForm.nextSteps}
                      onChange={(e) => setProgressForm({ ...progressForm, nextSteps: e.target.value })}
                      placeholder="Your next steps"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                    />
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-3 pt-1 sm:flex-row sm:items-center">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-600 transition hover:border-[#5B4CE6] hover:text-indigo-600 dark:border-zinc-700 dark:text-zinc-300">
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {progressFiles.length > 0
                        ? `${progressFiles.length} file(s) selected`
                        : 'Attach Files (Optional)'}
                    </span>
                    <input
                      type="file"
                      multiple
                      onChange={(e) => setProgressFiles(Array.from(e.target.files || []))}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={progressMutation.isPending}
                    className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {progressMutation.isPending ? 'Saving...' : 'Save Progress'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* 3. Submit Your Work */}
          {!isCompleted && (
            <section
              ref={submitSectionRef}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-[#27272A] dark:bg-[#121215] sm:p-6"
            >
              <div className="mb-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Submit Your Work</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A1AA]">
                  {isChangesRequested
                    ? 'Your mentor has requested some changes. Update your work and send it again.'
                    : 'When you finish the task, upload your work and send it to your mentor for review.'}
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onRequestSubmitConfirm();
                }}
                className="space-y-4"
              >
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Describe Your Work <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={submitForm.completionDescription}
                    onChange={(e) => setSubmitForm({ ...submitForm, completionDescription: e.target.value })}
                    placeholder="Briefly explain what you have completed..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Add a Link (Optional)
                  </label>
                  <input
                    type="url"
                    value={submitForm.githubUrl}
                    onChange={(e) => setSubmitForm({ ...submitForm, githubUrl: e.target.value })}
                    placeholder="Project link, GitHub link, or document link"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                </div>

                <div className="flex flex-col justify-between gap-3 pt-1 sm:flex-row sm:items-center">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-600 transition hover:border-emerald-500 hover:text-emerald-600 dark:border-zinc-700 dark:text-zinc-300">
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {submitFiles.length > 0
                        ? `${submitFiles.length} file(s) ready to upload`
                        : 'Upload Your Work (Files / Screenshots)'}
                    </span>
                    <input
                      type="file"
                      multiple
                      onChange={(e) => setSubmitFiles(Array.from(e.target.files || []))}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={submitMutation.isPending}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {submitMutation.isPending
                      ? 'Submitting...'
                      : isChangesRequested
                        ? 'Resubmit Work'
                        : 'Submit Work for Review'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* 4. Previous Updates (Collapsible Progress History) */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-[#27272A] dark:bg-[#121215]">
            <button
              type="button"
              onClick={() => setShowPreviousUpdates((prev) => !prev)}
              className="flex w-full items-center justify-between text-left"
            >
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Previous Updates ({progressUpdates.length})
              </span>
              {showPreviousUpdates ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {showPreviousUpdates && (
              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-[#242430]">
                {progressUpdates.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">No progress updates saved yet.</p>
                ) : (
                  progressUpdates.map((u) => (
                    <div
                      key={u._id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs dark:border-zinc-800 dark:bg-[#18181B]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold tabular-nums text-indigo-600 dark:text-indigo-300">
                          {u.progressPercent}% complete
                        </span>
                        <span className="tabular-nums text-slate-500 dark:text-zinc-400">
                          {u.timeSpentHours}h · {formatDateTime(u.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-slate-700 dark:text-zinc-200">{u.workCompleted}</p>
                      {u.challengesFaced && (
                        <p className="mt-1 text-rose-600 dark:text-rose-400">Problem: {u.challengesFaced}</p>
                      )}
                      {u.nextSteps && (
                        <p className="mt-1 text-slate-500 dark:text-zinc-400">Next: {u.nextSteps}</p>
                      )}
                      {u.attachments?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {u.attachments.map((att, aIdx) => (
                            <a
                              key={aIdx}
                              href={getAttachmentHref(att)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-slate-700 ring-1 ring-slate-200 hover:underline dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700"
                            >
                              <Paperclip className="h-3 w-3" /> {att.name}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </section>

          {/* 5. Submitted Work (Collapsible Submission History) */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-[#27272A] dark:bg-[#121215]">
            <button
              type="button"
              onClick={() => setShowSubmittedWork((prev) => !prev)}
              className="flex w-full items-center justify-between text-left"
            >
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Submitted Work ({submissions.length})
              </span>
              {showSubmittedWork ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {showSubmittedWork && (
              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-[#242430]">
                {submissions.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                    You haven&apos;t submitted work for this task yet.
                  </p>
                ) : (
                  submissions.map((s) => (
                    <div
                      key={s._id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs dark:border-zinc-800 dark:bg-[#18181B]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          Version {s.version} · {formatDate(s.createdAt)}
                        </span>
                        <StatusBadge status={friendlyReviewStatus(s.reviewStatus)} />
                      </div>
                      <p className="mt-1.5 text-slate-700 dark:text-zinc-300">{s.completionDescription}</p>
                      <div className="mt-2 flex flex-wrap gap-3">
                        {s.githubUrl && (
                          <a
                            href={formatExternalUrl(s.githubUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-300"
                          >
                            Attached Link <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {s.liveUrl && (
                          <a
                            href={formatExternalUrl(s.liveUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-300"
                          >
                            Live Link <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {s.attachments?.map((a, idx) => (
                          <a
                            key={idx}
                            href={getAttachmentHref(a)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-slate-700 hover:underline dark:text-zinc-300"
                          >
                            <Paperclip className="h-3 w-3" /> {a.name}
                          </a>
                        ))}
                      </div>
                      {s.mentorFeedback && (
                        <div className="mt-2.5 rounded-lg bg-white p-2.5 text-slate-700 ring-1 ring-slate-200/80 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800">
                          <strong>Mentor Feedback ({s.reviewedBy?.name || 'Mentor'}):</strong> {s.mentorFeedback}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        </div>

        {/* SIDE CONTENT – RIGHT COLUMN */}
        <div className="space-y-5">
          {/* 1. Task Information */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-[#27272A] dark:bg-[#121215]">
            <h2 className="mb-3.5 text-sm font-bold text-slate-900 dark:text-white">Task Information</h2>
            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-[#A1A1AA]">Department</dt>
                <dd className="font-medium text-slate-900 dark:text-zinc-200">{task.departmentId?.name || '—'}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-[#A1A1AA]">Priority</dt>
                <dd><StatusBadge status={task.priority} /></dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-[#A1A1AA]">Assigned Date</dt>
                <dd className="font-medium tabular-nums text-slate-900 dark:text-zinc-200">{formatDate(task.createdAt)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-[#A1A1AA]">Start Date</dt>
                <dd className="font-medium tabular-nums text-slate-900 dark:text-zinc-200">{formatDate(task.startDate)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-[#A1A1AA]">Due Date</dt>
                <dd className="font-medium tabular-nums text-slate-900 dark:text-zinc-200">{formatDate(task.dueDate)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-[#A1A1AA]">Estimated Hours</dt>
                <dd className="font-medium tabular-nums text-slate-900 dark:text-zinc-200">{task.estimatedHours}h</dd>
              </div>
            </dl>
          </section>

          {/* 2. Current Progress */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-[#27272A] dark:bg-[#121215]">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Current Progress</h2>
              <span className="text-lg font-bold tabular-nums text-indigo-600 dark:text-indigo-300">
                {progressPct}%
              </span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#27272A]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${isCompleted ? 'bg-emerald-500' : isChangesRequested ? 'bg-amber-500' : 'bg-indigo-600'
                  }`}
                style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={displayStatus} />
              {task.isOverdue && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="h-3.5 w-3.5" /> Overdue
                </span>
              )}
            </div>
          </section>

          {/* 3. Need Help? */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-[#27272A] dark:bg-[#121215]">
            <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
              Need Help? ({task.comments?.length || 0})
            </h2>

            <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
              {(task.comments || []).length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                  Have a question or stuck on something? Send a message to your mentor below.
                </p>
              ) : (
                (task.comments || []).map((c, idx) => (
                  <div key={idx} className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-[#18181B]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-zinc-200">
                        {c.authorName}
                      </span>
                      {c.isBlocker && (
                        <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                          Blocker
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-zinc-400">{c.message}</p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!commentText.trim()) return;
                commentMutation.mutate({ message: commentText, isBlocker });
              }}
              className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 dark:border-[#242430]"
            >
              <textarea
                rows={2}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Ask your mentor a question or explain a problem..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-400">
                  <input
                    type="checkbox"
                    checked={isBlocker}
                    onChange={(e) => setIsBlocker(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Mark as blocker
                </label>
                <button
                  type="submit"
                  disabled={commentMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> Send Message
                </button>
              </div>
            </form>
          </section>

          {/* 4. Mentor Feedback */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-[#27272A] dark:bg-[#121215]">
            <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">Mentor Feedback</h2>
            {!latestFeedbackSubmission ? (
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                No feedback from your mentor yet.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-zinc-200">
                    {latestFeedbackSubmission.reviewedBy?.name || task.mentorId?.name || 'Mentor'}
                  </span>
                  <StatusBadge status={friendlyReviewStatus(latestFeedbackSubmission.reviewStatus)} />
                </div>
                <p className="text-slate-700 dark:text-zinc-300">{latestFeedbackSubmission.mentorFeedback}</p>
                {latestFeedbackSubmission.improvementSuggestions && (
                  <p className="rounded-lg bg-slate-50 p-2.5 text-slate-600 dark:bg-[#18181B] dark:text-zinc-400">
                    <strong>Suggestions:</strong> {latestFeedbackSubmission.improvementSuggestions}
                  </p>
                )}
                {isCompleted && (
                  <div className="flex items-center gap-1.5 pt-1 font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" /> Approved &amp; Completed
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
