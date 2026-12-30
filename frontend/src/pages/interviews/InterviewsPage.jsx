import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  Plus,
  Video,
  ClipboardCheck,
  XCircle,
  AlertTriangle,
  Eye,
  Pencil,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DataTable } from '../../components/common/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FormModal } from '../../components/common/FormModal';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { DatePicker } from '../../components/common/DatePicker';
import { TimePicker } from '../../components/common/TimePicker';
import { Select } from '../../components/common/Select';

const TABS = [
  { id: 'all', label: 'All Interviews' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'today', label: 'Today' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

const pad2 = (n) => String(n).padStart(2, '0');
const getLocalYMD = (d = new Date()) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const getDefaultScheduleValues = () => {
  const now = new Date();
  const startDt = new Date(now.getTime() + 15 * 60 * 1000);
  const endDt = new Date(startDt.getTime() + 45 * 60 * 1000);
  const startYMD = getLocalYMD(startDt);
  const endYMD = getLocalYMD(endDt);
  return {
    date: startYMD,
    startTime: `${pad2(startDt.getHours())}:${pad2(startDt.getMinutes())}`,
    endTime: endYMD === startYMD ? `${pad2(endDt.getHours())}:${pad2(endDt.getMinutes())}` : '23:59',
  };
};

const getSafeMeetingUrl = (raw) => {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/[^\s]*)?$/i.test(trimmed)) return `https://${trimmed}`;
  return '';
};

const createScheduleSchema = (editingInterview) =>
  z
    .object({
      candidateId: z.string().min(1, 'Candidate is required'),
      interviewerId: z.string().min(1, 'Interviewer is required'),
      roundName: z.enum([
        'HR Round',
        'Technical Round',
        'Practical Round',
        'Managerial Round',
        'Final Round',
        'Custom Round',
      ]),
      customRoundName: z.string().max(100).optional(),
      date: z.string().min(1, 'Date is required'),
      startTime: z.string().min(1, 'Start time is required'),
      endTime: z.string().min(1, 'End time is required'),
      meetingPlatform: z.enum(['Google Meet', 'Zoom', 'Microsoft Teams', 'Other']),
      meetingLink: z.string().optional(),
      notes: z.string().optional(),
    })
    .superRefine((d, ctx) => {
      const todayYMD = getLocalYMD();
      const unchangedExistingStart =
        editingInterview &&
        d.date === getLocalYMD(new Date(editingInterview.scheduledAt)) &&
        d.startTime ===
          `${pad2(new Date(editingInterview.scheduledAt).getHours())}:${pad2(
            new Date(editingInterview.scheduledAt).getMinutes()
          )}`;

      if (!unchangedExistingStart) {
        if (d.date && d.date < todayYMD) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Please select a future date and time for the meeting.',
            path: ['date'],
          });
        } else if (d.date && d.startTime) {
          const startDt = new Date(`${d.date}T${d.startTime}`);
          if (Number.isNaN(startDt.getTime()) || startDt <= new Date()) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Please select a future date and time for the meeting.',
              path: ['startTime'],
            });
          }
        }
      }

      if (d.startTime && d.endTime && d.endTime <= d.startTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'End time must be after start time',
          path: ['endTime'],
        });
      }
    });

const EMPTY_CONFLICT_STATE = {
  checking: false,
  checked: false,
  hasConflict: false,
  conflictType: 'none',
  message: '',
  interviewerConflicts: [],
  candidateConflicts: [],
  conflicts: [],
};

const getBrowserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
};

const feedbackSchema = z.object({
  technicalKnowledge: z.coerce.number().int().min(1).max(5),
  communication: z.coerce.number().int().min(1).max(5),
  problemSolving: z.coerce.number().int().min(1).max(5),
  practicalSkills: z.coerce.number().int().min(1).max(5),
  overallPerformance: z.coerce.number().int().min(1).max(5),
  recommendation: z.enum(['Strong Hire', 'Hire', 'Hold', 'No Hire']),
  notes: z.string().optional(),
});

export const InterviewsPage = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const canSchedule = user?.role === 'admin' || user?.role === 'recruiter';

  const [tab, setTab] = useState(searchParams.get('tab') || 'all');
  const [page, setPage] = useState(1);
  const [scheduleOpen, setScheduleOpen] = useState(Boolean(searchParams.get('scheduleFor')));
  const [editingInterview, setEditingInterview] = useState(null);
  const [conflictState, setConflictState] = useState(EMPTY_CONFLICT_STATE);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [feedbackTarget, setFeedbackTarget] = useState(null);
  const [viewFeedbackTarget, setViewFeedbackTarget] = useState(null);

  const { data: interviewsRes, isLoading } = useQuery({
    queryKey: ['interviews', { tab, page }],
    queryFn: async () => {
      const params = new URLSearchParams({ tab, page, limit: 15 });
      return (await api.get(`/interviews?${params.toString()}`)).data;
    },
  });

  const { data: candidates = [] } = useQuery({
    queryKey: ['candidates-dropdown'],
    queryFn: async () => (await api.get('/candidates?limit=200')).data.data,
    enabled: canSchedule && scheduleOpen,
  });

  const { data: interviewers = [] } = useQuery({
    queryKey: ['assignable-interviewers'],
    queryFn: async () =>
      (await api.get('/users/assignable?role=interviewer,recruiter,admin')).data.data,
    enabled: canSchedule && scheduleOpen,
  });

  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!scheduleOpen) return;
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, [scheduleOpen]);

  const initialSchedule = useMemo(() => getDefaultScheduleValues(), []);
  const resolver = useMemo(
    () => zodResolver(createScheduleSchema(editingInterview)),
    [editingInterview]
  );

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    trigger,
    reset,
    formState: { errors },
  } = useForm({
    resolver,
    defaultValues: {
      candidateId: searchParams.get('scheduleFor') || '',
      interviewerId: '',
      roundName: 'Technical Round',
      customRoundName: '',
      meetingPlatform: 'Google Meet',
      meetingLink: '',
      notes: '',
      date: initialSchedule.date,
      startTime: initialSchedule.startTime,
      endTime: initialSchedule.endTime,
    },
  });

  const watchCandidate = watch('candidateId');
  const watchInterviewer = watch('interviewerId');
  const watchRoundName = watch('roundName');
  const watchDate = watch('date');
  const watchStart = watch('startTime');
  const watchEnd = watch('endTime');

  const todayYMD = getLocalYMD(now);
  const isTodaySelected = watchDate === todayYMD;
  const isUnchangedEditingStart = Boolean(
    editingInterview &&
      watchDate === getLocalYMD(new Date(editingInterview.scheduledAt)) &&
      watchStart ===
        `${pad2(new Date(editingInterview.scheduledAt).getHours())}:${pad2(
          new Date(editingInterview.scheduledAt).getMinutes()
        )}`
  );
  const isPastDate = Boolean(!isUnchangedEditingStart && watchDate && watchDate < todayYMD);
  const minStartTime = (() => {
    if (!isTodaySelected || isUnchangedEditingStart) return undefined;
    const nextMin = new Date(now.getTime() + 60 * 1000);
    if (getLocalYMD(nextMin) !== todayYMD) return '23:59';
    return `${pad2(nextMin.getHours())}:${pad2(nextMin.getMinutes())}`;
  })();
  const isPastTime = Boolean(
    !isUnchangedEditingStart &&
      watchDate &&
      watchStart &&
      !isPastDate &&
      new Date(`${watchDate}T${watchStart}`) <= now
  );

  const closeScheduleModal = () => {
    setScheduleOpen(false);
    setEditingInterview(null);
    setConflictState(EMPTY_CONFLICT_STATE);
  };

  const openCreateModal = () => {
    const defaults = getDefaultScheduleValues();
    setEditingInterview(null);
    setConflictState(EMPTY_CONFLICT_STATE);
    reset({
      candidateId: '',
      interviewerId: '',
      roundName: 'Technical Round',
      customRoundName: '',
      meetingPlatform: 'Google Meet',
      meetingLink: '',
      notes: '',
      date: defaults.date,
      startTime: defaults.startTime,
      endTime: defaults.endTime,
    });
    setScheduleOpen(true);
  };

  const openEditModal = (row) => {
    const startDt = new Date(row.scheduledAt);
    const endDt = new Date(row.endAt);
    setEditingInterview(row);
    setConflictState(EMPTY_CONFLICT_STATE);
    reset({
      candidateId: String(row.candidateId?._id || row.candidateId || ''),
      interviewerId: String(row.interviewerId?._id || row.interviewerId || ''),
      roundName: row.roundName || 'Technical Round',
      customRoundName: row.customRoundName || '',
      date: getLocalYMD(startDt),
      startTime: `${pad2(startDt.getHours())}:${pad2(startDt.getMinutes())}`,
      endTime: `${pad2(endDt.getHours())}:${pad2(endDt.getMinutes())}`,
      meetingPlatform: row.meetingPlatform || 'Google Meet',
      meetingLink: row.meetingLink || '',
      notes: row.notes || '',
    });
    setScheduleOpen(true);
  };

  useEffect(() => {
    if (!scheduleOpen) return undefined;

    if (
      (!watchInterviewer && !watchCandidate) ||
      !watchDate ||
      !watchStart ||
      !watchEnd ||
      watchEnd <= watchStart ||
      isPastDate ||
      isPastTime
    ) {
      setConflictState(EMPTY_CONFLICT_STATE);
      return undefined;
    }

    let cancelled = false;
    setConflictState((prev) => ({ ...prev, checking: true }));

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          scheduledAt: new Date(`${watchDate}T${watchStart}`).toISOString(),
          endAt: new Date(`${watchDate}T${watchEnd}`).toISOString(),
          timeZone: getBrowserTimeZone(),
        });
        if (watchInterviewer) params.set('interviewerId', watchInterviewer);
        if (watchCandidate) params.set('candidateId', watchCandidate);
        if (editingInterview?._id) params.set('excludeInterviewId', editingInterview._id);

        const res = await api.get(`/interviews/check-conflict?${params.toString()}`);
        if (cancelled) return;
        const report = res.data.data || {};
        setConflictState({
          checking: false,
          checked: true,
          hasConflict: Boolean(report.hasConflict),
          conflictType: report.conflictType || 'none',
          message: report.message || '',
          interviewerConflicts: report.interviewerConflicts || [],
          candidateConflicts: report.candidateConflicts || [],
          conflicts: report.conflicts || [],
        });
      } catch {
        if (cancelled) return;
        setConflictState(EMPTY_CONFLICT_STATE);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    watchCandidate,
    watchInterviewer,
    watchDate,
    watchStart,
    watchEnd,
    isPastDate,
    isPastTime,
    scheduleOpen,
    editingInterview?._id,
  ]);

  const scheduleMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        candidateId: values.candidateId,
        interviewerId: values.interviewerId,
        roundName: values.roundName,
        customRoundName: values.roundName === 'Custom Round' ? values.customRoundName || '' : '',
        scheduledAt: new Date(`${values.date}T${values.startTime}`).toISOString(),
        endAt: new Date(`${values.date}T${values.endTime}`).toISOString(),
        meetingPlatform: values.meetingPlatform,
        meetingLink: values.meetingLink,
        notes: values.notes,
        timeZone: getBrowserTimeZone(),
      };
      if (editingInterview?._id) {
        return {
          isEdit: true,
          res: (await api.patch(`/interviews/${editingInterview._id}`, payload)).data,
        };
      }
      return {
        isEdit: false,
        res: (await api.post('/interviews', payload)).data,
      };
    },
    onSuccess: ({ isEdit, res }) => {
      if (isEdit) {
        toast.success('Interview updated successfully');
      } else {
        const emailInfo = res?.data?.emailNotification;
        const candSent = emailInfo?.candidate?.sent;
        const intSent = emailInfo?.interviewer?.sent;

        if (candSent && intSent) {
          toast.success('Interview scheduled & emails sent to Candidate and Interviewer');
        } else if (candSent || intSent) {
          const skippedWho = candSent ? 'Interviewer' : 'Candidate';
          const skipReason = candSent
            ? emailInfo?.interviewer?.reason
            : emailInfo?.candidate?.reason;
          toast.warning(
            `Interview scheduled. ${candSent ? 'Candidate' : 'Interviewer'} email sent; ${skippedWho} email skipped (${skipReason || 'unavailable'}).`
          );
        } else {
          toast.warning(
            `Interview scheduled (Emails not sent: ${emailInfo?.reason || 'SMTP unavailable'})`
          );
        }
      }
      queryClient.invalidateQueries({ queryKey: ['interviews'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      closeScheduleModal();
      const defaults = getDefaultScheduleValues();
      reset({
        candidateId: '',
        interviewerId: '',
        roundName: 'Technical Round',
        customRoundName: '',
        meetingPlatform: 'Google Meet',
        meetingLink: '',
        notes: '',
        ...defaults,
      });
    },
    onError: (err) => {
      if (err?.response?.status === 409) {
        const report = err.response.data?.data || {};
        const message =
          err.response.data?.message ||
          report.message ||
          'Scheduling conflict detected. Please choose another time slot.';
        setConflictState({
          checking: false,
          checked: true,
          hasConflict: true,
          conflictType: report.conflictType || 'both',
          message,
          interviewerConflicts: report.interviewerConflicts || [],
          candidateConflicts: report.candidateConflicts || [],
          conflicts: report.conflicts || [],
        });
        toast.error(message);
        return;
      }
      toast.error(getErrorMessage(err));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id) => api.patch(`/interviews/${id}`, { status: 'cancelled' }),
    onSuccess: () => {
      toast.success('Interview cancelled');
      queryClient.invalidateQueries({ queryKey: ['interviews'] });
      setCancelTarget(null);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const fbForm = useForm({
    resolver: zodResolver(feedbackSchema),
    defaultValues: {
      technicalKnowledge: 4,
      communication: 4,
      problemSolving: 4,
      practicalSkills: 4,
      overallPerformance: 4,
      recommendation: 'Hire',
      notes: '',
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: async (values) => {
      return (
        await api.post('/feedback', {
          interviewId: feedbackTarget._id,
          ratings: {
            technicalKnowledge: values.technicalKnowledge,
            communication: values.communication,
            problemSolving: values.problemSolving,
            practicalSkills: values.practicalSkills,
            overallPerformance: values.overallPerformance,
          },
          recommendation: values.recommendation,
          notes: values.notes,
        })
      ).data;
    },
    onSuccess: () => {
      toast.success('Feedback scorecard submitted');
      queryClient.invalidateQueries({ queryKey: ['interviews'] });
      setFeedbackTarget(null);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const columns = [
    {
      key: 'candidate',
      label: 'Candidate',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">
            {row.candidateId?.fullName || '—'}
          </p>
          <p className="text-xs text-slate-400">{row.candidateId?.candidateCode}</p>
        </div>
      ),
    },
    { key: 'job', label: 'Job Position', render: (row) => row.jobId?.title || '—' },
    { key: 'dept', label: 'Department', render: (row) => row.departmentId?.name || '—' },
    { key: 'roundName', label: 'Round' },
    { key: 'interviewer', label: 'Interviewer', render: (row) => row.interviewerId?.name || '—' },
    {
      key: 'scheduledAt',
      label: 'Date & Time',
      render: (row) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800 dark:text-slate-200">
            {new Date(row.scheduledAt).toLocaleDateString()}
          </p>
          <p className="text-slate-400">
            {new Date(row.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            {' – '}
            {new Date(row.endAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <div className="flex flex-col gap-1">
          <StatusBadge status={row.status} />
          {row.feedback && <StatusBadge status={row.feedback.recommendation} />}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        const isAssignedInterviewer =
          String(row.interviewerId?._id || row.interviewerId) === String(user?._id);
        return (
          <div className="flex items-center gap-1.5">
            {(() => {
              const safeUrl = getSafeMeetingUrl(row.meetingLink);
              return safeUrl ? (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                  title={`Join ${row.meetingPlatform || 'Meeting'}`}
                >
                  <Video className="h-4 w-4" />
                </a>
              ) : null;
            })()}
            {isAssignedInterviewer && row.status !== 'cancelled' && (
              <button
                type="button"
                onClick={() => {
                  if (row.feedback?.ratings) {
                    fbForm.reset({
                      ...row.feedback.ratings,
                      recommendation: row.feedback.recommendation,
                      notes: row.feedback.notes || '',
                    });
                  } else {
                    fbForm.reset({
                      technicalKnowledge: 4,
                      communication: 4,
                      problemSolving: 4,
                      practicalSkills: 4,
                      overallPerformance: 4,
                      recommendation: 'Hire',
                      notes: '',
                    });
                  }
                  setFeedbackTarget(row);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/70"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                {row.feedback ? 'Edit Score' : 'Scorecard'}
              </button>
            )}
            {!isAssignedInterviewer && row.feedback && (
              <button
                type="button"
                onClick={() => setViewFeedbackTarget(row)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                title="View Feedback"
              >
                <Eye className="h-4 w-4" />
              </button>
            )}
            {canSchedule && row.status === 'scheduled' && (
              <button
                type="button"
                onClick={() => openEditModal(row)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                title="Edit / Reschedule Interview"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {canSchedule && row.status === 'scheduled' && (
              <button
                type="button"
                onClick={() => setCancelTarget(row)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
                title="Cancel Interview"
              >
                <XCircle className="h-4 w-4" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Interviews"
        subtitle="Schedule rounds, prevent interviewer & candidate conflicts, and capture structured scorecards"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Interviews' }]}
        actions={
          canSchedule && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Schedule Interview
            </button>
          )
        }
      />

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-[#27272A]">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setPage(1);
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              tab === t.id
                ? 'bg-indigo-600 text-white dark:bg-[#818CF8]/20 dark:text-[#818CF8] dark:ring-1 dark:ring-[#818CF8]/30'
                : 'text-slate-600 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <DataTable
        columns={columns}
        data={interviewsRes?.data || []}
        loading={isLoading}
        pagination={interviewsRes?.meta}
        onPageChange={setPage}
        emptyTitle="No interviews found"
        emptyDescription="Scheduled interviews will appear here."
      />

      {/* Schedule / Edit Interview Modal */}
      <FormModal
        open={scheduleOpen}
        onClose={closeScheduleModal}
        title={editingInterview ? 'Edit / Reschedule Interview' : 'Schedule Interview'}
        subtitle={
          editingInterview
            ? `Update time, interviewer, candidate, or details for ${editingInterview.roundName}`
            : 'Availability is verified automatically for both interviewer and candidate'
        }
      >
        <form onSubmit={handleSubmit((v) => scheduleMutation.mutate(v))} className="space-y-4">
          {conflictState.checking && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
              <span>Checking interviewer and candidate availability...</span>
            </div>
          )}

          {!conflictState.checking && conflictState.hasConflict && (
            <div className="flex items-start gap-2.5 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-semibold">
                  {conflictState.conflictType === 'both'
                    ? 'Interviewer & Candidate Scheduling Conflict'
                    : conflictState.conflictType === 'candidate'
                    ? 'Candidate Scheduling Conflict'
                    : 'Interviewer Scheduling Conflict'}
                </p>
                <p>{conflictState.message}</p>
                {conflictState.conflicts?.length > 0 && (
                  <ul className="mt-1 space-y-1 border-t border-rose-200/80 pt-1.5 text-[11px] dark:border-rose-500/20">
                    {conflictState.conflicts.map((c) => (
                      <li key={c._id} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">
                          {c.roundName}
                          {c.candidate?.fullName ? ` · ${c.candidate.fullName}` : ''}
                          {c.interviewer?.name ? ` with ${c.interviewer.name}` : ''}
                        </span>
                        <span className="tabular-nums opacity-90">{c.timeRange}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {!conflictState.checking && conflictState.checked && !conflictState.hasConflict && watchCandidate && watchInterviewer && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Both interviewer and candidate are available for this time slot.</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Candidate <span className="text-rose-500">*</span>
              </label>
              <Select
                value={watch('candidateId') || ''}
                onChange={(v) => setValue('candidateId', v, { shouldValidate: true, shouldDirty: true })}
                placeholder="Select candidate"
                options={[
                  { value: '', label: 'Select candidate' },
                  ...candidates.map((c) => ({
                    value: c._id,
                    label: `${c.fullName} (${c.candidateCode})`,
                  })),
                ]}
              />
              {errors.candidateId && (
                <p className="mt-1 text-xs text-rose-500">{errors.candidateId.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Interviewer <span className="text-rose-500">*</span>
              </label>
              <Select
                value={watch('interviewerId') || ''}
                onChange={(v) => setValue('interviewerId', v, { shouldValidate: true, shouldDirty: true })}
                placeholder="Select interviewer"
                options={[
                  { value: '', label: 'Select interviewer' },
                  ...interviewers.map((u) => ({
                    value: u._id,
                    label: `${u.name} (${u.role})`,
                  })),
                ]}
              />
              {errors.interviewerId && (
                <p className="mt-1 text-xs text-rose-500">{errors.interviewerId.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Interview Round <span className="text-rose-500">*</span>
              </label>
              <Select
                value={watch('roundName') || 'Technical Round'}
                onChange={(v) => setValue('roundName', v, { shouldValidate: true, shouldDirty: true })}
                options={[
                  'HR Round',
                  'Technical Round',
                  'Practical Round',
                  'Managerial Round',
                  'Final Round',
                  'Custom Round',
                ]}
              />
            </div>

            {watchRoundName === 'Custom Round' && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Custom Round Name
                </label>
                <input
                  placeholder="e.g. System Design Round"
                  {...register('customRoundName')}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Date <span className="text-rose-500">*</span>
              </label>
              <DatePicker
                value={watch('date') || ''}
                onChange={(v) => {
                  setValue('date', v, { shouldValidate: true, shouldDirty: true });
                  trigger(['date', 'startTime', 'endTime']);
                }}
                minDate={todayYMD}
                allowClear={false}
                placeholder="Select interview date"
              />
              {errors.date && (
                <p className="mt-1 text-xs text-rose-500">{errors.date.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Start Time <span className="text-rose-500">*</span>
              </label>
              <TimePicker
                value={watch('startTime') || ''}
                minTime={minStartTime}
                onChange={(v) => {
                  setValue('startTime', v, { shouldValidate: true, shouldDirty: true });
                  if (watchEnd && v >= watchEnd) {
                    const [h, m] = v.split(':').map(Number);
                    const nextEnd = new Date(2000, 0, 1, h, m + 45);
                    const nextEndStr =
                      nextEnd.getDate() === 1
                        ? `${pad2(nextEnd.getHours())}:${pad2(nextEnd.getMinutes())}`
                        : '23:45';
                    setValue('endTime', nextEndStr, { shouldValidate: true, shouldDirty: true });
                  }
                }}
                placeholder="Select start time"
              />
              {(errors.startTime || isPastTime) && (
                <p className="mt-1 text-xs text-rose-500">
                  {errors.startTime?.message || 'Please select a future date and time for the meeting.'}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                End Time <span className="text-rose-500">*</span>
              </label>
              <TimePicker
                value={watch('endTime') || ''}
                minTime={watchStart || minStartTime}
                strictMin={Boolean(watchStart)}
                onChange={(v) => setValue('endTime', v, { shouldValidate: true, shouldDirty: true })}
                placeholder="Select end time"
              />
              {errors.endTime && (
                <p className="mt-1 text-xs text-rose-500">{errors.endTime.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Meeting Platform
              </label>
              <Select
                value={watch('meetingPlatform') || 'Google Meet'}
                onChange={(v) => setValue('meetingPlatform', v, { shouldValidate: true, shouldDirty: true })}
                options={['Google Meet', 'Zoom', 'Microsoft Teams', 'Other']}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Meeting URL
              </label>
              <input
                placeholder="https://meet.google.com/..."
                {...register('meetingLink')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Interview Notes
            </label>
            <textarea
              rows={2}
              {...register('notes')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeScheduleModal}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                scheduleMutation.isPending || conflictState.checking || conflictState.hasConflict
              }
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {scheduleMutation.isPending
                ? editingInterview
                  ? 'Saving...'
                  : 'Scheduling...'
                : conflictState.checking
                ? 'Checking...'
                : editingInterview
                ? 'Save Changes'
                : 'Confirm Interview'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Feedback Scorecard Modal */}
      <FormModal
        open={Boolean(feedbackTarget)}
        onClose={() => setFeedbackTarget(null)}
        title={`Interview Scorecard — ${feedbackTarget?.candidateId?.fullName || ''}`}
        subtitle={`${feedbackTarget?.roundName || ''} (Rate 1 to 5)`}
      >
        <form
          onSubmit={fbForm.handleSubmit((v) => feedbackMutation.mutate(v))}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              ['technicalKnowledge', 'Technical Knowledge'],
              ['communication', 'Communication'],
              ['problemSolving', 'Problem Solving'],
              ['practicalSkills', 'Practical Skills'],
              ['overallPerformance', 'Overall Performance'],
            ].map(([field, label]) => (
              <div key={field}>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {label} (1–5)
                </label>
                <Select
                  value={String(fbForm.watch(field) ?? 4)}
                  onChange={(v) => fbForm.setValue(field, Number(v), { shouldValidate: true, shouldDirty: true })}
                  options={[5, 4, 3, 2, 1].map((n) => ({
                    value: String(n),
                    label: `${n} / 5`,
                  }))}
                />
              </div>
            ))}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Recommendation <span className="text-rose-500">*</span>
              </label>
              <Select
                value={fbForm.watch('recommendation') || 'Hire'}
                onChange={(v) => fbForm.setValue('recommendation', v, { shouldValidate: true, shouldDirty: true })}
                options={['Strong Hire', 'Hire', 'Hold', 'No Hire']}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Written Feedback &amp; Notes
            </label>
            <textarea
              rows={3}
              {...fbForm.register('notes')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFeedbackTarget(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={feedbackMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              {feedbackMutation.isPending ? 'Submitting...' : 'Submit Scorecard'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* View Feedback Modal */}
      <FormModal
        open={Boolean(viewFeedbackTarget)}
        onClose={() => setViewFeedbackTarget(null)}
        title={`Feedback — ${viewFeedbackTarget?.candidateId?.fullName || ''}`}
      >
        {viewFeedbackTarget?.feedback && (
          <div className="space-y-3 text-sm text-slate-700 dark:text-[#A1A1AA]">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-[#A1A1AA]">
                Interviewer: <strong className="text-slate-900 dark:text-[#F1F5F9]">{viewFeedbackTarget.interviewerId?.name}</strong>
              </span>
              <StatusBadge status={viewFeedbackTarget.feedback.recommendation} />
            </div>
            <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50 p-3.5 text-xs text-slate-700 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
              <div>Technical: <strong className="text-slate-900 dark:text-[#F1F5F9]">{viewFeedbackTarget.feedback.ratings?.technicalKnowledge}/5</strong></div>
              <div>Communication: <strong className="text-slate-900 dark:text-[#F1F5F9]">{viewFeedbackTarget.feedback.ratings?.communication}/5</strong></div>
              <div>Problem Solving: <strong className="text-slate-900 dark:text-[#F1F5F9]">{viewFeedbackTarget.feedback.ratings?.problemSolving}/5</strong></div>
              <div>Practical Skills: <strong className="text-slate-900 dark:text-[#F1F5F9]">{viewFeedbackTarget.feedback.ratings?.practicalSkills}/5</strong></div>
              <div>Overall: <strong className="text-slate-900 dark:text-[#F1F5F9]">{viewFeedbackTarget.feedback.ratings?.overallPerformance}/5</strong></div>
            </div>
          </div>
        )}
      </FormModal>

      <ConfirmationDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => cancelMutation.mutate(cancelTarget._id)}
        loading={cancelMutation.isPending}
        title="Cancel Interview"
        message={`Cancel ${cancelTarget?.roundName} with ${cancelTarget?.candidateId?.fullName}?`}
        confirmText="Cancel Interview"
      />
    </div>
  );
};
