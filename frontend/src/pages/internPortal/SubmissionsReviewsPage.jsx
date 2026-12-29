import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileCheck2, ExternalLink, Paperclip, Eye } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Select } from '../../components/common/Select';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';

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

const isImageAttachment = (att) =>
  /\.(png|jpe?g|webp|gif)$/i.test(att?.name || '') || att?.mimeType?.startsWith('image/');

export const SubmissionsReviewsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [reviewStatus, setReviewStatus] = useState('');

  const { data: submissions = [], isLoading } = useQuery({
    queryKey: ['intern-submissions', reviewStatus],
    queryFn: async () => {
      const params = reviewStatus ? `?reviewStatus=${encodeURIComponent(reviewStatus)}` : '';
      return (await api.get(`/intern-portal/submissions${params}`)).data.data;
    },
    refetchInterval: 15000,
  });

  const portalRole = pathname.startsWith('/intern-management/mentor')
    ? 'mentor'
    : pathname.startsWith('/intern-management/guide')
    ? 'guide'
    : pathname.startsWith('/intern-management/intern')
    ? 'intern'
    : user?.role;
  const isIntern = portalRole === 'intern';
  const taskBase = isIntern
    ? '/intern-management/intern/tasks'
    : portalRole === 'mentor'
    ? '/intern-management/mentor/tasks'
    : '/intern-management/guide/tasks';

  return (
    <div className="space-y-6">
      <PageHeader
        title={isIntern ? 'My Submissions' : 'Task Submissions & Reviews'}
        subtitle={
          isIntern
            ? 'Track all versions of your submitted work and mentor review decisions'
            : 'Review intern work submissions, inspect deliverables, and approve or request revisions'
        }
        actions={
          <div className="w-48">
            <Select
              value={reviewStatus}
              onChange={setReviewStatus}
              options={[
                { value: '', label: 'All Review Statuses' },
                { value: 'Pending Review', label: 'Pending Review' },
                { value: 'Approved', label: 'Approved' },
                { value: 'Revision Requested', label: 'Revision Requested' },
              ]}
            />
          </div>
        }
      />

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : submissions.length === 0 ? (
        <EmptyState icon={FileCheck2} title="No submissions found" description="Task submissions will appear here once interns submit completed work." />
      ) : (
        <div className="space-y-3">
          {submissions.map((sub) => (
            <div key={sub._id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-indigo-600 dark:text-[#818CF8]">
                    {sub.taskId?.taskCode} · v{sub.version}
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    {sub.taskId?.title || 'Task'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                    Submitted by {sub.internId?.name} · {new Date(sub.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={sub.reviewStatus} />
                  <button
                    type="button"
                    onClick={() => navigate(`${taskBase}/${sub.taskId?._id}`)}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <Eye className="h-3.5 w-3.5" /> {isIntern ? 'Open Task' : 'Review'}
                  </button>
                </div>
              </div>

              <p className="mt-3 text-sm text-slate-700 dark:text-zinc-300">{sub.completionDescription}</p>

              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {sub.githubUrl && (
                  <a
                    href={formatExternalUrl(sub.githubUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50/70 px-2 py-1 text-indigo-600 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                  >
                    GitHub <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {sub.liveUrl && (
                  <a
                    href={formatExternalUrl(sub.liveUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50/70 px-2 py-1 text-indigo-600 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                  >
                    Live URL <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {sub.attachments?.map((a, idx) => (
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
              {sub.attachments?.some(isImageAttachment) && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {sub.attachments.filter(isImageAttachment).map((a, idx) => (
                    <a
                      key={idx}
                      href={getAttachmentHref(a)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block overflow-hidden rounded-lg border border-slate-200 dark:border-zinc-700"
                    >
                      <img src={getAttachmentHref(a)} alt={a.name} className="h-20 w-28 object-cover transition hover:opacity-90" />
                    </a>
                  ))}
                </div>
              )}

              {sub.mentorFeedback && (
                <p className="mt-3 rounded-lg bg-slate-100 p-2.5 text-xs text-slate-700 dark:bg-[#18181B] dark:text-zinc-300">
                  <strong>Mentor Feedback ({sub.reviewedBy?.name || 'Mentor'}):</strong> {sub.mentorFeedback}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
