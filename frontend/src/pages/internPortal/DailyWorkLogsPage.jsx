import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookOpen, Plus, Search, MessageSquare, Paperclip, Upload, X } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Select } from '../../components/common/Select';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';

export const DailyWorkLogsPage = () => {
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
  const isIntern = portalRole === 'intern';
  const canReview = ['mentor', 'admin'].includes(portalRole);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [reviewingId, setReviewingId] = useState(null);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewStatus, setReviewStatus] = useState('Reviewed');
  const [files, setFiles] = useState([]);

  const [form, setForm] = useState({
    reportDate: getTodayYMD(),
    workSummary: '',
    importantTopics: '',
    technologiesUsed: '',
    problemsFaced: '',
    solutionsImplemented: '',
    blockers: '',
    newThingsLearned: '',
    learningOutcomes: '',
    timeSpentHours: '6',
    tomorrowsPlan: '',
    status: 'Submitted',
  });

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['daily-logs', { search, statusFilter, dateFrom, dateTo }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      return (await api.get(`/intern-portal/daily-logs?${params.toString()}`)).data.data;
    },
    refetchInterval: 15000,
  });

  const saveMutation = useMutation({
    mutationFn: async (submitStatus) => {
      const fd = new FormData();
      Object.entries({ ...form, status: submitStatus }).forEach(([k, v]) => fd.append(k, v));
      files.forEach((f) => fd.append('attachments', f));
      if (editingId) {
        return api.patch(`/intern-portal/daily-logs/${editingId}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      }
      return api.post('/intern-portal/daily-logs', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    },
    onSuccess: () => {
      toast.success('Daily work log saved');
      setFormOpen(false);
      setEditingId(null);
      setFiles([]);
      queryClient.invalidateQueries({ queryKey: ['daily-logs'] });
      queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, payload }) => api.post(`/intern-portal/daily-logs/${id}/review`, payload),
    onSuccess: () => {
      toast.success('Daily log reviewed');
      setReviewingId(null);
      setReviewComment('');
      queryClient.invalidateQueries({ queryKey: ['daily-logs'] });
      queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const openEdit = (log) => {
    setEditingId(log._id);
    setForm({
      reportDate: log.reportDate,
      workSummary: log.workSummary || '',
      importantTopics: log.importantTopics || '',
      technologiesUsed: (log.technologiesUsed || []).join(', '),
      problemsFaced: log.problemsFaced || '',
      solutionsImplemented: log.solutionsImplemented || '',
      blockers: log.blockers || '',
      newThingsLearned: log.newThingsLearned || '',
      learningOutcomes: log.learningOutcomes || '',
      timeSpentHours: String(log.timeSpentHours ?? 6),
      tomorrowsPlan: log.tomorrowsPlan || '',
      status: log.status === 'Draft' ? 'Draft' : 'Submitted',
    });
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Work Logs & Internship Journal"
        subtitle={
          isIntern
            ? 'Document your daily work, technologies learned, blockers, and next-day plan'
            : 'Review daily internship reports and provide mentor feedback'
        }
        actions={
          isIntern && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setFormOpen((v) => !v);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> {formOpen ? 'Close Form' : 'New Daily Log'}
            </button>
          )
        }
      />

      {isIntern && formOpen && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
          <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
            {editingId ? 'Edit Daily Work Log' : 'Create Daily Work Log'}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Report Date <span className="text-rose-500">*</span></label>
              <DatePicker value={form.reportDate} onChange={(v) => setForm({ ...form, reportDate: v })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Time Spent (Hours)</label>
              <input
                type="number"
                min="0"
                max="24"
                step="0.5"
                value={form.timeSpentHours}
                onChange={(e) => setForm({ ...form, timeSpentHours: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Work Completed Today <span className="text-rose-500">*</span></label>
              <textarea
                rows={3}
                value={form.workSummary}
                onChange={(e) => setForm({ ...form, workSummary: e.target.value })}
                placeholder="Summarize what you worked on today..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Technologies / Tools Used</label>
              <input
                type="text"
                value={form.technologiesUsed}
                onChange={(e) => setForm({ ...form, technologiesUsed: e.target.value })}
                placeholder="React, Node.js, MongoDB..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Important Topics Covered</label>
              <input
                type="text"
                value={form.importantTopics}
                onChange={(e) => setForm({ ...form, importantTopics: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Problems / Challenges</label>
              <textarea
                rows={2}
                value={form.problemsFaced}
                onChange={(e) => setForm({ ...form, problemsFaced: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Solutions Implemented</label>
              <textarea
                rows={2}
                value={form.solutionsImplemented}
                onChange={(e) => setForm({ ...form, solutionsImplemented: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">New Things Learned</label>
              <textarea
                rows={2}
                value={form.newThingsLearned}
                onChange={(e) => setForm({ ...form, newThingsLearned: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Plan for Next Working Day</label>
              <textarea
                rows={2}
                value={form.tomorrowsPlan}
                onChange={(e) => setForm({ ...form, tomorrowsPlan: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-zinc-300">
                Attachments / Screenshots
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs font-medium text-indigo-600 transition hover:bg-indigo-100 hover:text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:border-indigo-400/50 dark:hover:bg-indigo-500/20 dark:hover:text-indigo-200">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Choose Files</span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.zip"
                    onChange={(e) => setFiles(Array.from(e.target.files || []))}
                    className="sr-only"
                  />
                </label>
                <span className="text-xs text-slate-500 dark:text-zinc-400">
                  {files.length > 0 ? `${files.length} file(s) selected` : 'No file chosen'}
                </span>
              </div>
              {files.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {files.map((f, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                    >
                      <Paperclip className="h-3 w-3 shrink-0" />
                      <span className="max-w-[180px] truncate">{f.name}</span>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-500"
                        aria-label={`Remove ${f.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate('Draft')}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Save as Draft
            </button>
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate('Submitted')}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Submit to Mentor
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search summary, topics, date..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9]"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: '', label: 'All Statuses' },
            ...(isIntern ? [{ value: 'Draft', label: 'Draft' }] : []),
            { value: 'Submitted', label: 'Submitted' },
            { value: 'Reviewed', label: 'Reviewed' },
            { value: 'Needs Improvement', label: 'Needs Improvement' },
          ]}
        />
        <DatePicker value={dateFrom} onChange={setDateFrom} placeholder="From date" />
        <DatePicker value={dateTo} onChange={setDateTo} placeholder="To date" />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : logs.length === 0 ? (
        <EmptyState icon={BookOpen} title="No daily work logs found" description="Submitted daily reports will appear here." />
      ) : (
        <div className="space-y-4">
          {logs.map((log) => (
            <div key={log._id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] tabular-nums">
                    {log.reportDate}
                  </span>
                  <span className="mx-2 text-slate-300 dark:text-zinc-700">·</span>
                  <span className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                    {log.internId?.name} · {log.timeSpentHours}h logged
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={log.status} />
                  {isIntern && ['Draft', 'Needs Improvement'].includes(log.status) && (
                    <button
                      type="button"
                      onClick={() => openEdit(log)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      Edit
                    </button>
                  )}
                  {canReview && log.status !== 'Draft' && (
                    <button
                      type="button"
                      onClick={() => setReviewingId(reviewingId === log._id ? null : log._id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      <MessageSquare className="h-3 w-3" /> Review
                    </button>
                  )}
                </div>
              </div>

              <p className="mt-3 text-sm text-slate-700 dark:text-zinc-300">{log.workSummary}</p>

              {(log.technologiesUsed?.length > 0 || log.newThingsLearned || log.tomorrowsPlan) && (
                <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-3 text-xs dark:bg-[#18181B] sm:grid-cols-2">
                  {log.technologiesUsed?.length > 0 && (
                    <div><strong className="text-slate-700 dark:text-zinc-200">Technologies:</strong> {log.technologiesUsed.join(', ')}</div>
                  )}
                  {log.newThingsLearned && (
                    <div><strong className="text-slate-700 dark:text-zinc-200">Learned:</strong> {log.newThingsLearned}</div>
                  )}
                  {log.problemsFaced && (
                    <div><strong className="text-slate-700 dark:text-zinc-200">Problems:</strong> {log.problemsFaced}</div>
                  )}
                  {log.tomorrowsPlan && (
                    <div><strong className="text-slate-700 dark:text-zinc-200">Next Plan:</strong> {log.tomorrowsPlan}</div>
                  )}
                </div>
              )}

              {log.attachments?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  {log.attachments.map((a, idx) => (
                    <a key={idx} href={a.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400">
                      <Paperclip className="h-3 w-3" /> {a.name}
                    </a>
                  ))}
                </div>
              )}

              {log.mentorComment && (
                <p className="mt-3 rounded-lg bg-indigo-500/10 p-2.5 text-xs text-indigo-700 dark:text-indigo-300">
                  <strong>Mentor Comment ({log.reviewedBy?.name || 'Mentor'}):</strong> {log.mentorComment}
                </p>
              )}

              {reviewingId === log._id && (
                <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 dark:border-zinc-800">
                  <div className="flex gap-2">
                    <Select
                      value={reviewStatus}
                      onChange={setReviewStatus}
                      options={[
                        { value: 'Reviewed', label: 'Reviewed' },
                        { value: 'Needs Improvement', label: 'Needs Improvement' },
                      ]}
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Write mentor feedback on this daily log..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={reviewMutation.isPending}
                      onClick={() =>
                        reviewMutation.mutate({ id: log._id, payload: { status: reviewStatus, mentorComment: reviewComment } })
                      }
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      Save Review
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
