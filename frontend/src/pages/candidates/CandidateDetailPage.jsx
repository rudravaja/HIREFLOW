import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Mail,
  Phone,
  MapPin,
  FileText,
  Download,
  Edit2,
  CalendarPlus,
  ArrowRightCircle,
  XCircle,
  GraduationCap,
  ExternalLink,
  ArchiveRestore,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Timeline } from '../../components/common/Timeline';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { CandidateFormModal } from './CandidateFormModal';

const STAGE_ORDER = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired'];

export const CandidateDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const canManage = user?.role === 'admin' || user?.role === 'recruiter';
  const isAdmin = user?.role === 'admin';

  const [editOpen, setEditOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [resumeLoading, setResumeLoading] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['candidate-detail', id],
    queryFn: async () => (await api.get(`/candidates/${id}`)).data.data,
  });

  const stageMutation = useMutation({
    mutationFn: ({ stage }) => api.patch(`/candidates/${id}/stage`, { stage }),
    onMutate: async ({ stage }) => {
      await queryClient.cancelQueries({ queryKey: ['candidate-detail', id] });
      const previous = queryClient.getQueryData(['candidate-detail', id]);
      queryClient.setQueryData(['candidate-detail', id], (old) =>
        old?.candidate ? { ...old, candidate: { ...old.candidate, stage } } : old
      );
      setRejectOpen(false);
      return { previous };
    },
    onSuccess: (_, vars) => {
      toast.success(`Candidate moved to ${vars.stage}`);
      queryClient.invalidateQueries({ queryKey: ['candidate-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['candidates'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err, _, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['candidate-detail', id], context.previous);
      }
      toast.error(getErrorMessage(err));
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () => api.patch(`/candidates/${id}/restore`),
    onSuccess: (res) => {
      toast.success(res?.data?.message || 'Candidate restored to Active Candidates');
      setRestoreConfirmOpen(false);
      queryClient.invalidateQueries({ queryKey: ['candidate-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['candidates'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
      setRestoreConfirmOpen(false);
    },
  });

  if (isLoading) return <LoadingSkeleton rows={8} />;

  const candidate = data?.candidate;
  if (!candidate) return null;

  const currentIdx = STAGE_ORDER.indexOf(candidate.stage);
  const nextStage = currentIdx >= 0 && currentIdx < STAGE_ORDER.length - 1 ? STAGE_ORDER[currentIdx + 1] : null;

  const handleViewResume = async () => {
    // Open the tab synchronously inside the click handler so browsers do not block it after awaiting the request
    const popup = window.open('', '_blank');
    if (popup) {
      popup.opener = null;
      popup.document.title = candidate.resumeOriginalName || 'Loading Resume...';
      popup.document.body.innerHTML =
        '<p style="font-family:system-ui,sans-serif;padding:24px;color:#64748b;">Loading resume PDF...</p>';
    }

    try {
      setResumeLoading(true);
      const res = await api.get(`/candidates/${candidate._id}/resume`, {
        responseType: 'blob',
      });
      const blobUrl = window.URL.createObjectURL(
        new Blob([res.data], { type: 'application/pdf' })
      );
      if (popup && !popup.closed) {
        popup.location.href = blobUrl;
      } else {
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
      }
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err) {
      if (popup && !popup.closed) popup.close();
      toast.error(getErrorMessage(err, 'Failed to load resume PDF'));
    } finally {
      setResumeLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{candidate.fullName}</span>
            {candidate.isArchived && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-300">
                Archived
              </span>
            )}
          </span>
        }
        subtitle={`${candidate.candidateCode} · Applied for ${candidate.jobId?.title || 'Position'} (${candidate.departmentId?.name || ''})`}
        breadcrumbs={[
          { label: 'Dashboard', to: '/' },
          {
            label: candidate.isArchived ? 'Archived Candidates' : 'Candidates',
            to: candidate.isArchived ? '/candidates?tab=archived' : '/candidates',
          },
          { label: candidate.candidateCode },
        ]}
        actions={
          canManage && (
            <>
              {isAdmin && candidate.isArchived && (
                <button
                  type="button"
                  onClick={() => setRestoreConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <ArchiveRestore className="h-3.5 w-3.5" /> Unarchive
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:hover:bg-[#18181B]"
              >
                <Edit2 className="h-3.5 w-3.5" /> Edit
              </button>
              <button
                type="button"
                onClick={() => navigate(`/interviews?scheduleFor=${candidate._id}`)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-[#818CF8]/30 dark:bg-[#818CF8]/15 dark:text-[#818CF8] dark:hover:bg-[#818CF8]/25"
              >
                <CalendarPlus className="h-3.5 w-3.5" /> Schedule Interview
              </button>
              {nextStage && (
                <button
                  type="button"
                  onClick={() => {
                    if (nextStage === 'Interview') {
                      navigate(`/interviews?scheduleFor=${candidate._id}`);
                      return;
                    }
                    stageMutation.mutate({ stage: nextStage });
                  }}
                  disabled={stageMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <ArrowRightCircle className="h-3.5 w-3.5" /> Move to {nextStage}
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate(`/internships?createFor=${candidate._id}`)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <GraduationCap className="h-3.5 w-3.5" /> Create Internship
                </button>
              )}
              {candidate.stage !== 'Rejected' && (
                <button
                  type="button"
                  onClick={() => setRejectOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-100 dark:border-[#FB7185]/30 dark:bg-[#FB7185]/15 dark:text-[#FB7185] dark:hover:bg-[#FB7185]/25"
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </button>
              )}
            </>
          )
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column: Personal Info & Resume */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Candidate Profile
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge
                  status={candidate.source === 'website' ? 'Applied Online' : 'Manually Added'}
                />
                <StatusBadge status={candidate.stage} />
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-[#A1A1AA]">
              <div className="flex flex-wrap items-center gap-2">
                <Mail className="h-4 w-4 text-slate-400" />
                <span>{candidate.email}</span>
                <StatusBadge
                  status={
                    candidate.emailVerified
                      ? 'Verified'
                      : candidate.emailVerificationStatus || 'Not Verified'
                  }
                />
              </div>
              {candidate.emailVerified && candidate.emailVerifiedAt && (
                <p className="pl-6 text-[11px] text-emerald-600 dark:text-[#34D399]">
                  Verified on {new Date(candidate.emailVerifiedAt).toLocaleString()}
                </p>
              )}
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-slate-400" />
                <span>{candidate.phone}</span>
              </div>
              {candidate.location && (
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  <span>{candidate.location}</span>
                </div>
              )}
              {candidate.education && (
                <div className="pt-2">
                  <p className="text-[11px] font-medium uppercase text-slate-400">Education</p>
                  <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                    {candidate.education}
                  </p>
                </div>
              )}
              {candidate.college && (
                <div className="pt-2">
                  <p className="text-[11px] font-medium uppercase text-slate-400">College / University</p>
                  <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                    {candidate.college}
                  </p>
                </div>
              )}
              {candidate.availability && (
                <div className="pt-2">
                  <p className="text-[11px] font-medium uppercase text-slate-400">Availability</p>
                  <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                    {candidate.availability}
                  </p>
                </div>
              )}
              {candidate.coverNote && (
                <div className="pt-2">
                  <p className="text-[11px] font-medium uppercase text-slate-400">Cover Letter</p>
                  <p className="mt-0.5 whitespace-pre-line text-slate-700 dark:text-slate-300">
                    {candidate.coverNote}
                  </p>
                </div>
              )}
              {candidate.skills?.length > 0 && (
                <div className="pt-2">
                  <p className="mb-1.5 text-[11px] font-medium uppercase text-slate-400">Skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {candidate.skills.map((s) => (
                      <span
                        key={s}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {(candidate.linkedinUrl || candidate.portfolioUrl) && (
                <div className="flex gap-3 pt-2">
                  {candidate.linkedinUrl && (
                    <a
                      href={candidate.linkedinUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                    >
                      LinkedIn <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {candidate.portfolioUrl && (
                    <a
                      href={candidate.portfolioUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                    >
                      Portfolio <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Resume Document
            </h2>
            {candidate.resumeUrl ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-[#27272A] dark:bg-[#18181B]">
                  <div className="flex items-center gap-2 truncate">
                    <FileText className="h-4 w-4 shrink-0 text-indigo-600 dark:text-[#818CF8]" />
                    <span className="truncate text-xs font-medium text-slate-700 dark:text-[#F1F5F9]">
                      {candidate.resumeOriginalName || 'resume.pdf'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleViewResume}
                    disabled={resumeLoading}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {resumeLoading ? 'Loading...' : 'View / Download'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">No resume uploaded for this candidate.</p>
            )}
          </div>

          {data?.otherApplications?.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
              <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Other Applications ({data.otherApplications.length})
              </h2>
              <div className="space-y-2">
                {data.otherApplications.map((app) => (
                  <button
                    key={app._id}
                    type="button"
                    onClick={() => navigate(`/candidates/${app._id}`)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50 p-2.5 text-left text-xs transition hover:border-indigo-300 dark:border-[#27272A] dark:bg-[#18181B] dark:hover:border-[#818CF8]/50"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-[#F1F5F9]">
                        {app.jobId?.title || 'Position'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                        {app.candidateCode} · {app.departmentId?.name}
                      </p>
                    </div>
                    <StatusBadge status={app.stage} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Interviews, Feedback, Internships, Employee Conversion & Activity */}
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
            <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Interview History ({data?.interviews?.length || 0})
            </h2>
            {!data?.interviews?.length ? (
              <p className="text-xs text-slate-400 dark:text-[#71717A]">No interviews scheduled yet.</p>
            ) : (
              <div className="space-y-3">
                {data.interviews.map((i) => (
                  <div
                    key={i._id}
                    className="flex flex-col justify-between gap-2 rounded-lg border border-slate-100 p-3 dark:border-[#27272A] dark:bg-[#18181B]/50 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                        {i.roundName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                        Interviewer: {i.interviewerId?.name} · {new Date(i.scheduledAt).toLocaleString()}
                      </p>
                    </div>
                    <StatusBadge status={i.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
            <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Interview Feedback ({data?.feedbacks?.length || 0})
            </h2>
            {!data?.feedbacks?.length ? (
              <p className="text-xs text-slate-400 dark:text-[#71717A]">No feedback submitted yet.</p>
            ) : (
              <div className="space-y-3">
                {data.feedbacks.map((fb) => (
                  <div
                    key={fb._id}
                    className="rounded-lg border border-slate-100 p-4 dark:border-[#27272A] dark:bg-[#18181B]/50"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-800 dark:text-[#F1F5F9]">
                        By {fb.interviewerId?.name}
                      </p>
                      <StatusBadge status={fb.recommendation} />
                    </div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-[#A1A1AA]">
                      Overall Rating: <strong className="dark:text-[#F1F5F9]">{fb.ratings?.overallPerformance}/5</strong> · Technical:{' '}
                      {fb.ratings?.technicalKnowledge}/5 · Communication: {fb.ratings?.communication}/5
                    </p>
                    {fb.notes && (
                      <p className="mt-2 text-xs italic text-slate-500 dark:text-[#71717A]">
                        &ldquo;{fb.notes}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {user?.role !== 'interviewer' && (
            <>
              <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
                <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Internship &amp; Employee Conversion History
                </h2>
                {!data?.internships?.length && !data?.employee ? (
                  <p className="text-xs text-slate-400">
                    No internship or employee conversion records for this candidate.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data?.internships?.map((intern) => (
                      <div
                        key={intern._id}
                        onClick={() => navigate(`/internships/${intern._id}`)}
                        className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-100 p-3 hover:bg-slate-50 dark:border-[#27272A] dark:hover:bg-[#18181B]/60"
                      >
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            {intern.internshipCode} — {intern.positionId?.title}
                          </p>
                          <p className="text-xs text-slate-500">
                            Dept: {intern.departmentId?.name} ·{' '}
                            {new Date(intern.startDate).toLocaleDateString()} –{' '}
                            {new Date(intern.endDate).toLocaleDateString()}
                          </p>
                        </div>
                        <StatusBadge status={intern.status} />
                      </div>
                    ))}
                    {data?.employee && (
                      <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            Employee {data.employee.employeeCode} — {data.employee.designation}
                          </p>
                          <p className="text-xs text-slate-500">
                            Dept: {data.employee.departmentId?.name} · Joined:{' '}
                            {new Date(data.employee.joiningDate).toLocaleDateString()}
                          </p>
                        </div>
                        <StatusBadge status={data.employee.status} />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
                <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Activity Timeline
                </h2>
                <Timeline
                  items={(data?.activities || []).map((a) => ({
                    _id: a._id,
                    title: `${a.actorName} — ${a.action}`,
                    description: a.newValue ? JSON.stringify(a.newValue) : '',
                    date: a.createdAt,
                  }))}
                />
              </div>
            </>
          )}
        </div>
      </div>

      <CandidateFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        candidate={candidate}
      />

      <ConfirmationDialog
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        onConfirm={() => stageMutation.mutate({ stage: 'Rejected' })}
        loading={stageMutation.isPending}
        title="Reject Candidate"
        message={`Are you sure you want to move ${candidate.fullName} to Rejected?`}
        confirmText="Reject Candidate"
      />

      <ConfirmationDialog
        open={restoreConfirmOpen}
        onClose={() => setRestoreConfirmOpen(false)}
        onConfirm={() => restoreMutation.mutate()}
        loading={restoreMutation.isPending}
        title="Unarchive Candidate"
        message={`Restore ${candidate.fullName} back to Active Candidates?`}
        confirmText="Unarchive"
      />
    </div>
  );
};
