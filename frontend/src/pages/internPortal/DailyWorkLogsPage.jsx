import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, MessageSquare, BookOpen } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SearchBar } from '../../components/common/SearchBar';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';
import { FormModal } from '../../components/common/FormModal';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';

export const DailyWorkLogsPage = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isIntern = user?.role === 'intern';
  const canReview = user?.role === 'admin' || user?.role === 'mentor';

  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [writeOpen, setWriteOpen] = useState(false);

  const [reportDate, setReportDate] = useState(getTodayYMD());
  const [workSummary, setWorkSummary] = useState('');
  const [topicsCovered, setTopicsCovered] = useState('');
  const [technologiesUsed, setTechnologiesUsed] = useState('');
  const [problemsFaced, setProblemsFaced] = useState('');
  const [solutionsImplemented, setSolutionsImplemented] = useState('');
  const [newThingsLearned, setNewThingsLearned] = useState('');
  const [timeSpentHours, setTimeSpentHours] = useState(6);
  const [tomorrowsPlan, setTomorrowsPlan] = useState('');

  const [reviewTarget, setReviewTarget] = useState(null);
  const [mentorComment, setMentorComment] = useState('');

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['daily-work-logs', { search, dateFrom, dateTo }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      return (await api.get(`/intern-portal/daily-logs?${params.toString()}`)).data.data;
    },
  });

  const saveMutation = useMutation({
    mutationFn: (status) =>
      api.post('/intern-portal/daily-logs', {
        reportDate,
        workSummary,
        topicsCovered,
        technologiesUsed,
        problemsFaced,
        solutionsImplemented,
        newThingsLearned,
        timeSpentHours: Number(timeSpentHours),
        tomorrowsPlan,
        status,
      }),
    onSuccess: (_, status) => {
      toast.success(status === 'Draft' ? 'Draft saved' : 'Daily work report submitted');
      setWriteOpen(false);
      setWorkSummary('');
      setTopicsCovered('');
      setTechnologiesUsed('');
      setProblemsFaced('');
      setSolutionsImplemented('');
      setNewThingsLearned('');
      setTomorrowsPlan('');
      queryClient.invalidateQueries({ queryKey: ['daily-work-logs'] });
      queryClient.invalidateQueries({ queryKey: ['intern-dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const reviewMutation = useMutation({
    mutationFn: () =>
      api.patch(`/intern-portal/daily-logs/${reviewTarget._id}/review`, { mentorComment }),
    onSuccess: () => {
      toast.success('Mentor comment added');
      setReviewTarget(null);
      setMentorComment('');
      queryClient.invalidateQueries({ queryKey: ['daily-work-logs'] });
      queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={isIntern ? 'My Daily Work Log' : 'Intern Daily Work Blogs'}
        subtitle="Document daily work completed, technologies learned, problems solved, and mentor feedback"
        actions={
          isIntern && (
            <button
              type="button"
              onClick={() => setWriteOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Write Daily Report
            </button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search summary, topics, or date..."
          className="w-full sm:w-64"
        />
        <div className="w-36">
          <DatePicker compact value={dateFrom} onChange={setDateFrom} placeholder="From date" />
        </div>
        <div className="w-36">
          <DatePicker compact value={dateTo} onChange={setDateTo} placeholder="To date" />
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No daily work reports yet"
          description="Daily internship work blogs and learning journals will appear here."
        />
      ) : (
        <div className="space-y-4">
          {logs.map((log) => (
            <div
              key={log._id}
              className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    {log.internId?.name} · <span className="tabular-nums">{log.reportDate}</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                    {log.departmentId?.name} · {log.timeSpentHours}h logged
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={log.status} />
                  {canReview && log.status === 'Submitted' && (
                    <button
                      type="button"
                      onClick={() => setReviewTarget(log)}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      <MessageSquare className="h-3.5 w-3.5" /> Comment &amp; Review
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-3 space-y-2 text-xs text-slate-600 dark:text-[#A1A1AA]">
                <p className="text-sm text-slate-800 dark:text-[#E4E4E7]">{log.workSummary}</p>
                {log.newThingsLearned && (
                  <p>
                    <strong className="text-slate-800 dark:text-[#F1F5F9]">Learned:</strong>{' '}
                    {log.newThingsLearned}
                  </p>
                )}
                {log.problemsFaced && (
                  <p>
                    <strong className="text-slate-800 dark:text-[#F1F5F9]">Problems &amp; Solutions:</strong>{' '}
                    {log.problemsFaced} {log.solutionsImplemented ? `→ ${log.solutionsImplemented}` : ''}
                  </p>
                )}
                {log.tomorrowsPlan && (
                  <p>
                    <strong className="text-slate-800 dark:text-[#F1F5F9]">Tomorrow&apos;s Plan:</strong>{' '}
                    {log.tomorrowsPlan}
                  </p>
                )}
                {log.technologiesUsed?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {log.technologiesUsed.map((tech) => (
                      <span
                        key={tech}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-[#18181B] dark:text-[#A1A1AA]"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                )}
                {log.mentorComment && (
                  <div className="mt-2 rounded-lg border border-emerald-200/70 bg-emerald-50/50 p-3 dark:border-[#34D399]/25 dark:bg-[#34D399]/10">
                    <p className="font-semibold text-emerald-800 dark:text-[#34D399]">
                      Mentor Review ({log.reviewedBy?.name || 'Mentor'}):
                    </p>
                    <p className="mt-0.5 text-slate-700 dark:text-[#E4E4E7]">{log.mentorComment}</p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Write Daily Blog Modal */}
      <FormModal
        open={writeOpen}
        onClose={() => setWriteOpen(false)}
        title="Write Daily Work Report"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Report Date *</label>
              <DatePicker value={reportDate} onChange={setReportDate} allowClear={false} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Time Spent (Hours)</label>
              <input
                type="number"
                step="0.5"
                value={timeSpentHours}
                onChange={(e) => setTimeSpentHours(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B]"
              />
            </div>
          </div>
          <textarea
            rows={3}
            value={workSummary}
            onChange={(e) => setWorkSummary(e.target.value)}
            placeholder="Work Summary * (what you worked on today)"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B]"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              value={topicsCovered}
              onChange={(e) => setTopicsCovered(e.target.value)}
              placeholder="Important Topics Covered"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B]"
            />
            <input
              value={technologiesUsed}
              onChange={(e) => setTechnologiesUsed(e.target.value)}
              placeholder="Technologies Used (comma separated)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B]"
            />
            <input
              value={problemsFaced}
              onChange={(e) => setProblemsFaced(e.target.value)}
              placeholder="Problems Faced"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B]"
            />
            <input
              value={solutionsImplemented}
              onChange={(e) => setSolutionsImplemented(e.target.value)}
              placeholder="Solutions Implemented"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B]"
            />
          </div>
          <textarea
            rows={2}
            value={newThingsLearned}
            onChange={(e) => setNewThingsLearned(e.target.value)}
            placeholder="New Things Learned Today"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B]"
          />
          <input
            value={tomorrowsPlan}
            onChange={(e) => setTomorrowsPlan(e.target.value)}
            placeholder="Tomorrow's Plan"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B]"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={!workSummary.trim() || saveMutation.isPending}
              onClick={() => saveMutation.mutate('Draft')}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium dark:border-[#27272A]"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={!workSummary.trim() || saveMutation.isPending}
              onClick={() => saveMutation.mutate('Submitted')}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Submit Report
            </button>
          </div>
        </div>
      </FormModal>

      {/* Mentor Review Modal */}
      <FormModal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Review Report — ${reviewTarget?.internId?.name} (${reviewTarget?.reportDate})`}
      >
        <div className="space-y-4">
          <textarea
            rows={3}
            value={mentorComment}
            onChange={(e) => setMentorComment(e.target.value)}
            placeholder="Add mentor feedback or learning recommendations *"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium dark:border-[#27272A]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!mentorComment.trim() || reviewMutation.isPending}
              onClick={() => reviewMutation.mutate()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Save Review
            </button>
          </div>
        </div>
      </FormModal>
    </div>
  );
};
