import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ClipboardCheck,
  Play,
  Check,
  Star,
  ChevronRight,
  ArrowRight,
  Code2,
  FileText,
  Layers,
  User as UserIcon,
  Calendar,
  Clock,
  Users,
  Mail,
  Building2,
  Zap,
  CheckSquare,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { UserAvatar } from '../../components/common/UserAvatar';

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : '—';

const formatDateTime = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  const datePart = dt.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
  const timePart = dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return `${datePart} • ${timePart}`;
};

const friendlyStatus = (status) => {
  if (status === 'Submitted for Review' || status === 'Resubmitted') return 'Submitted';
  if (status === 'Revision Requested') return 'Revision Required';
  if (status === 'Approved') return 'Completed';
  if (status === 'Accepted') return 'In Progress';
  return status;
};

const getProgressMessage = (displayStatus, progress) => {
  if (displayStatus === 'Completed') return 'Great job! Task completed.';
  if (displayStatus === 'Submitted') return 'Submitted for mentor review.';
  if (displayStatus === 'Revision Required') return 'Needs updates — check mentor feedback.';
  if (displayStatus === 'Assigned' && !progress) return 'Ready to start when you are.';
  if (progress >= 75) return 'Almost there! Keep pushing. 🚀';
  return "Keep going! You're on track. 🚀";
};

const getCtaLabel = (displayStatus) => {
  if (displayStatus === 'Assigned') return 'Start Working';
  if (displayStatus === 'In Progress') return 'Continue Working';
  if (displayStatus === 'Submitted') return 'View Submission';
  if (displayStatus === 'Revision Required') return 'Update Work';
  return 'View Task';
};

const getCategoryIcon = (category = '') => {
  const c = category.toLowerCase();
  if (c.includes('dev') || c.includes('code') || c.includes('eng') || c.includes('api')) return Code2;
  if (c.includes('doc') || c.includes('content') || c.includes('write')) return FileText;
  return Layers;
};

const PRIORITY_BADGE_CLASS = {
  Critical: 'bg-rose-50 text-rose-600 ring-1 ring-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
  High: 'bg-rose-50 text-rose-600 ring-1 ring-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
  Medium: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  Low: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200/80 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700',
};

const TIMELINE_DOTS = ['bg-blue-500', 'bg-emerald-500', 'bg-violet-500', 'bg-amber-500'];

const STATUS_ACTION_PRIORITY = {
  'Revision Required': 0,
  'In Progress': 1,
  Assigned: 2,
  Submitted: 3,
  Completed: 4,
};

export const InternDashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();

  const { data, isLoading } = useQuery({
    queryKey: ['intern-dashboard'],
    queryFn: async () => (await api.get('/intern-portal/intern/dashboard')).data.data,
    refetchInterval: 15000,
  });

  const k = data?.kpis || {};
  const internship = data?.internship;
  const tasks = data?.tasks || [];
  const recentActivity = data?.recentActivity || [];
  const mentor = internship?.mentorId;

  const firstName = (user?.name || 'Intern').split(' ')[0];

  // Pick the single most relevant actionable task for the featured My Tasks card
  const featuredTask = useMemo(() => {
    if (!tasks.length) return null;
    const sorted = [...tasks].sort((a, b) => {
      const rankA = STATUS_ACTION_PRIORITY[friendlyStatus(a.status)] ?? 5;
      const rankB = STATUS_ACTION_PRIORITY[friendlyStatus(b.status)] ?? 5;
      if (rankA !== rankB) return rankA - rankB;
      if (Boolean(a.isOverdue) !== Boolean(b.isOverdue)) return a.isOverdue ? -1 : 1;
      const dueA = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const dueB = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      return dueA - dueB;
    });
    return sorted[0];
  }, [tasks]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 animate-pulse rounded-full bg-slate-200 dark:bg-zinc-800" />
          <div className="space-y-2">
            <div className="h-6 w-44 animate-pulse rounded-lg bg-slate-200 dark:bg-zinc-800" />
            <div className="h-4 w-60 animate-pulse rounded-lg bg-slate-200 dark:bg-zinc-800" />
          </div>
        </div>
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  const featuredDisplayStatus = featuredTask ? friendlyStatus(featuredTask.status) : null;
  const featuredProgress = featuredTask?.progressPercent || 0;
  const FeaturedCatIcon = featuredTask ? getCategoryIcon(featuredTask.category) : Code2;
  const featuredPriorityBadge = featuredTask
    ? PRIORITY_BADGE_CLASS[featuredTask.priority] || PRIORITY_BADGE_CLASS.Medium
    : '';

  const totalTasksCount = k.totalAssignedTasks ?? 0;
  const completedTasksCount = k.completedTasks ?? 0;
  const completionRate = totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (completionRate / 100) * ringCircumference;

  const sectionTransition = (delay = 0) =>
    shouldReduceMotion ? { duration: 0 } : { duration: 0.28, delay, ease: [0.22, 1, 0.36, 1] };

  return (
    <div className="space-y-6">
      {/* 1. Welcome Hero Banner with Standout Continuous Orbital Pulse */}
      <motion.section
        initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={sectionTransition(0)}
        className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] dark:border-[#27272A] dark:bg-[#121215] sm:p-6"
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-indigo-500/10 blur-3xl dark:bg-indigo-500/15" />

        <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <UserAvatar
              user={user}
              name={user?.name}
              avatarUrl={user?.avatarUrl}
              size="lg"
              className="h-14 w-14 shrink-0 ring-4 ring-slate-100 shadow-sm dark:ring-[#18181B]"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-[26px]">
                  Hello, {firstName}! <span aria-hidden="true">👋</span>
                </h1>
                {internship?.departmentId?.name && (
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-600 ring-1 ring-indigo-200/70 dark:bg-indigo-500/10 dark:text-[#818CF8] dark:ring-indigo-500/20">
                    {internship.departmentId.name}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-[#A1A1AA]">
                Welcome to your internship dashboard — track your tasks, daily logs, and mentor feedback.
              </p>
            </div>
          </div>

          {/* Standout Continuous Animation: Orbital Completion Pulse */}
          <div className="flex items-center gap-3.5 self-start px-2 py-1 sm:self-auto">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
              <motion.div
                animate={
                  shouldReduceMotion
                    ? undefined
                    : { scale: [1, 1.12, 1], opacity: [0.3, 0.55, 0.3] }
                }
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute inset-1 rounded-full bg-indigo-500/20 blur-md"
              />
              <motion.svg
                viewBox="0 0 68 68"
                className="absolute inset-0 h-full w-full"
                animate={shouldReduceMotion ? undefined : { rotate: 360 }}
                transition={{ duration: 22, repeat: Infinity, ease: 'linear' }}
              >
                <circle
                  cx="34"
                  cy="34"
                  r="31"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                  className="text-indigo-400/50 dark:text-indigo-400/40"
                />
              </motion.svg>
              <svg viewBox="0 0 68 68" className="relative h-full w-full -rotate-90">
                <circle
                  cx="34"
                  cy="34"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  className="text-slate-200 dark:text-[#27272A]"
                />
                <motion.circle
                  cx="34"
                  cy="34"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#intern-orbit-grad)"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  initial={shouldReduceMotion ? false : { strokeDashoffset: ringCircumference }}
                  animate={{ strokeDashoffset: ringOffset }}
                  transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                />
                <defs>
                  <linearGradient id="intern-orbit-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#6366F1" />
                    <stop offset="100%" stopColor="#34D399" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="absolute text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                {completionRate}%
              </span>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#71717A]">
                Completion
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {completedTasksCount} of {totalTasksCount} tasks
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                Live Progress
              </p>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 2. Dashboard Summary Cards (Exactly 4 equal-height cards) */}
      <motion.section
        initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={sectionTransition(0.06)}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <motion.button
          type="button"
          whileHover={shouldReduceMotion ? undefined : { y: -2 }}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
          onClick={() => navigate('/intern-management/intern/tasks')}
          className="group flex h-full items-center gap-4 rounded-2xl border border-slate-200/70 bg-white p-5 text-left shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] transition-colors duration-200 hover:border-blue-300/80 hover:shadow-md dark:border-[#27272A] dark:bg-[#121215] dark:hover:border-blue-500/40"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 transition group-hover:scale-105 dark:bg-blue-500/15 dark:text-blue-400">
            <ClipboardCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="text-2xl font-bold leading-tight tabular-nums text-slate-900 dark:text-white">
              {k.totalAssignedTasks ?? 0}
            </p>
            <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">Total Tasks</p>
          </div>
        </motion.button>

        <motion.button
          type="button"
          whileHover={shouldReduceMotion ? undefined : { y: -2 }}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
          onClick={() => navigate('/intern-management/intern/tasks')}
          className="group flex h-full items-center gap-4 rounded-2xl border border-slate-200/70 bg-white p-5 text-left shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] transition-colors duration-200 hover:border-violet-300/80 hover:shadow-md dark:border-[#27272A] dark:bg-[#121215] dark:hover:border-violet-500/40"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-violet-600 transition group-hover:scale-105 dark:bg-violet-500/15 dark:text-violet-400">
            <Play className="h-5 w-5 fill-current" />
          </div>
          <div>
            <p className="text-2xl font-bold leading-tight tabular-nums text-slate-900 dark:text-white">
              {k.inProgressTasks ?? 0}
            </p>
            <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">In Progress</p>
          </div>
        </motion.button>

        <motion.button
          type="button"
          whileHover={shouldReduceMotion ? undefined : { y: -2 }}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
          onClick={() => navigate('/intern-management/intern/tasks')}
          className="group flex h-full items-center gap-4 rounded-2xl border border-slate-200/70 bg-white p-5 text-left shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] transition-colors duration-200 hover:border-emerald-300/80 hover:shadow-md dark:border-[#27272A] dark:bg-[#121215] dark:hover:border-emerald-500/40"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 transition group-hover:scale-105 dark:bg-emerald-500/15 dark:text-emerald-400">
            <Check className="h-6 w-6 stroke-[2.5]" />
          </div>
          <div>
            <p className="text-2xl font-bold leading-tight tabular-nums text-slate-900 dark:text-white">
              {k.completedTasks ?? 0}
            </p>
            <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">Completed</p>
          </div>
        </motion.button>

        <motion.button
          type="button"
          whileHover={shouldReduceMotion ? undefined : { y: -2 }}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
          onClick={() => navigate('/intern-management/intern/mentor')}
          className="group flex h-full items-center justify-between gap-3 rounded-2xl border border-slate-200/70 bg-white p-5 text-left shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] transition-colors duration-200 hover:border-amber-300/80 hover:shadow-md dark:border-[#27272A] dark:bg-[#121215] dark:hover:border-amber-500/40"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-500 transition group-hover:scale-105 dark:bg-amber-500/15 dark:text-amber-400">
              <Star className="h-5 w-5 fill-current" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">Your Mentor</p>
              <p className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-white">
                {mentor?.name || 'Unassigned'}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
        </motion.button>
      </motion.section>

      {/* 3. My Tasks – Full-width section with ONE featured 3-column task card */}
      <motion.section
        initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={sectionTransition(0.12)}
        className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] dark:border-[#27272A] dark:bg-[#121215] sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <CheckSquare className="h-4 w-4" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">My Tasks</h2>
          </div>

          <button
            type="button"
            onClick={() => navigate('/intern-management/intern/tasks')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700 dark:text-[#818CF8]"
          >
            View All Tasks <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {!featuredTask ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No tasks assigned yet"
            description="When your mentor assigns a task, it will appear here."
          />
        ) : (
          <div
            onClick={() => navigate(`/intern-management/intern/tasks/${featuredTask._id}`)}
            className="group cursor-pointer rounded-2xl border border-slate-200/80 bg-[#FAFBFD] p-4 transition-all duration-200 hover:border-indigo-300/80 hover:bg-white hover:shadow-sm dark:border-[#27272A] dark:bg-[#18181B] dark:hover:border-indigo-500/40 dark:hover:bg-[#1F1F23] sm:p-5"
          >
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              {/* Column 1: Task Information */}
              <div className="flex min-w-0 flex-1 items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-100/80 text-indigo-600 dark:bg-indigo-500/15 dark:text-[#818CF8]">
                  <FeaturedCatIcon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-base font-bold text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-[#A5B4FC]">
                    {featuredTask.title}
                  </h3>
                  <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-[#A1A1AA]">
                    {featuredTask.description || 'Open task details to view instructions and deliverables.'}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-[#A1A1AA]">
                    <span className="inline-flex items-center gap-1.5">
                      <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                      Assigned by:{' '}
                      <strong className="font-medium text-slate-700 dark:text-zinc-200">
                        {featuredTask.mentorId?.name || mentor?.name || 'Mentor'}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      Due:{' '}
                      <strong className="font-medium text-slate-700 dark:text-zinc-200">
                        {formatDate(featuredTask.dueDate)}
                      </strong>
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${featuredPriorityBadge}`}
                    >
                      {featuredTask.priority} Priority
                    </span>
                    {featuredTask.isOverdue && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-600 ring-1 ring-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30">
                        <Clock className="h-3 w-3" /> Overdue
                      </span>
                    )}
                    {featuredDisplayStatus === 'Submitted' && (
                      <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30">
                        Submitted
                      </span>
                    )}
                    {featuredDisplayStatus === 'Revision Required' && (
                      <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
                        Revision Required
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Column 2: Your Progress */}
              <div className="flex flex-col justify-center lg:w-64 lg:border-l lg:border-slate-200/80 lg:pl-6 dark:lg:border-[#2A2A38]">
                <p className="text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">Your Progress</p>
                <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {featuredProgress}%
                </p>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-[#27272A]">
                  <motion.div
                    initial={shouldReduceMotion ? false : { width: 0 }}
                    animate={{ width: `${Math.min(100, Math.max(0, featuredProgress))}%` }}
                    transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                    className={`h-full rounded-full ${
                      featuredDisplayStatus === 'Revision Required' ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                </div>
                <p className="mt-2 text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                  {getProgressMessage(featuredDisplayStatus, featuredProgress)}
                </p>
              </div>

              {/* Column 3: Main Action */}
              <div className="flex shrink-0 items-center">
                <motion.button
                  type="button"
                  whileHover={shouldReduceMotion ? undefined : { scale: 1.02 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/intern-management/intern/tasks/${featuredTask._id}`);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition-colors hover:bg-indigo-700 lg:w-auto"
                >
                  {getCtaLabel(featuredDisplayStatus)} <ArrowRight className="h-3.5 w-3.5" />
                </motion.button>
              </div>
            </div>
          </div>
        )}
      </motion.section>

      {/* 4. Bottom Section – Two-Column Layout: My Mentor + Recent Activity */}
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={sectionTransition(0.18)}
        className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      >
        {/* Left: My Mentor */}
        <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] dark:border-[#27272A] dark:bg-[#121215] sm:p-6">
          <div className="mb-5 flex items-center gap-2.5">
            <Users className="h-4 w-4 text-slate-700 dark:text-indigo-300" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">My Mentor</h2>
          </div>

          {!mentor ? (
            <EmptyState
              icon={Users}
              title="No mentor assigned yet"
              description="HR will assign a mentor to your internship soon."
            />
          ) : (
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <UserAvatar
                  user={mentor}
                  name={mentor.name}
                  avatarUrl={mentor.avatarUrl}
                  size="lg"
                  className="h-16 w-16 shrink-0 ring-2 ring-slate-100 dark:ring-[#27272A]"
                />
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate text-base font-bold text-slate-900 dark:text-white">{mentor.name}</p>
                  <p className="truncate text-xs font-medium text-slate-600 dark:text-zinc-300">
                    {mentor.designation || 'Senior Mentor'}
                  </p>
                  <p className="flex items-center gap-1.5 pt-0.5 text-xs text-slate-500 dark:text-[#A1A1AA]">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    {mentor.departmentId?.name || internship?.departmentId?.name || 'Department'}
                  </p>
                </div>
              </div>

              <div className="sm:border-l sm:border-slate-200/80 sm:pl-5 dark:sm:border-[#27272A]">
                {mentor.email ? (
                  <a
                    href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(mentor.email)}&su=${encodeURIComponent('HireFlow Internship — Query')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Email ${mentor.email}`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#18181B] dark:text-zinc-200 dark:hover:bg-[#27272A] sm:w-auto"
                  >
                    <Mail className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
                    Contact Mentor
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('/intern-management/intern/mentor')}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#18181B] dark:text-zinc-200 dark:hover:bg-[#27272A] sm:w-auto"
                  >
                    <Mail className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
                    Contact Mentor
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Right: Recent Activity */}
        <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] dark:border-[#27272A] dark:bg-[#121215] sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Zap className="h-4 w-4 text-indigo-600 dark:text-[#818CF8]" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Recent Activity</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/intern-management/intern/tasks')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-[#818CF8]"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">No recent task activity yet.</p>
          ) : (
            <div className="relative space-y-4 pl-5">
              <div className="absolute bottom-2 left-[5px] top-2 w-px bg-slate-200 dark:bg-[#27272A]" />
              {recentActivity.slice(0, 3).map((act, idx) => {
                const dotColor = TIMELINE_DOTS[idx % TIMELINE_DOTS.length];
                return (
                  <div
                    key={act.id}
                    onClick={() => act.taskId && navigate(`/intern-management/intern/tasks/${act.taskId}`)}
                    className="group relative cursor-pointer"
                  >
                    <span
                      className={`absolute -left-5 top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-[#14141B] ${dotColor}`}
                    />
                    <p className="text-[11px] font-medium tabular-nums text-slate-400 dark:text-zinc-500">
                      {formatDateTime(act.at)}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-slate-700 transition group-hover:text-indigo-600 dark:text-zinc-200 dark:group-hover:text-[#A5B4FC]">
                      {act.title}
                      {act.detail ? ` — ${act.detail}` : ''}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </motion.div>
    </div>
  );
};
