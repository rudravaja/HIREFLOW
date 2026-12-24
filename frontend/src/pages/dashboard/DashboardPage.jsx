import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, useInView } from 'framer-motion';
import {
  Users,
  Briefcase,
  CalendarClock,
  GraduationCap,
  Award,
  UserCheck,
  ClipboardList,
  Clock,
  Activity,
  Globe,
  UserPlus,
  Inbox,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useChartTheme } from '../../utils/chartTheme';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';

const PIE_COLORS = ['#16A34A', '#0EA5E9', '#4F46E5', '#EF4444'];

const ScrollChartContainer = ({ className = 'h-64', children }) => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, amount: 0.25 });

  return (
    <div ref={ref} className={className}>
      {isInView && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="h-full w-full"
        >
          {children}
        </motion.div>
      )}
    </div>
  );
};

export const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const chart = useChartTheme();
  const pieColors = [chart.colors.success, chart.colors.info, chart.colors.primary, chart.colors.danger];

  const { data, isLoading, isError } = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const res = await api.get('/dashboard');
      return res.data.data;
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Dashboard" subtitle="Loading live workspace metrics..." />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <EmptyState
        title="Unable to load dashboard"
        description="Please verify your connection to the backend API."
      />
    );
  }

  if (data.role === 'interviewer') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Welcome back, ${user?.name}`}
          subtitle="Your assigned interviews and evaluation queue"
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <DashboardCard
            title="Assigned Candidates"
            value={k.assignedCandidates}
            icon={Users}
            accentColor="indigo"
            onClick={() => navigate('/candidates')}
          />
          <DashboardCard
            title="Upcoming Interviews"
            value={k.upcomingInterviews}
            icon={CalendarClock}
            accentColor="sky"
            onClick={() => navigate('/interviews')}
          />
          <DashboardCard
            title="Completed Interviews"
            value={k.completedInterviews}
            icon={Award}
            accentColor="emerald"
            onClick={() => navigate('/interviews')}
          />
          <DashboardCard
            title="Pending Feedback"
            value={k.pendingFeedback}
            icon={ClipboardList}
            accentColor="amber"
            onClick={() => navigate('/interviews')}
          />
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
          <h2
            data-typo="section-title"
            className="mb-4 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]"
          >
            Upcoming Assigned Interviews
          </h2>
          {!data.upcomingInterviews?.length ? (
            <EmptyState
              title="No upcoming interviews"
              description="Interviews assigned to you will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#27272A]">
              {data.upcomingInterviews.map((item) => (
                <div
                  key={item._id}
                  onClick={() => navigate('/interviews')}
                  className="flex cursor-pointer flex-col justify-between gap-2 py-3 transition hover:bg-slate-50/70 dark:hover:bg-[#18181B]/60 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                      {item.candidateId?.fullName}{' '}
                      <span className="text-xs text-slate-400 dark:text-[#71717A]">
                        ({item.candidateId?.candidateCode})
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                      {item.jobId?.title} · {item.roundName}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-[#A1A1AA]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {new Date(item.scheduledAt).toLocaleString()}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const kpis = data.kpis;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Dashboard"
        subtitle="Real-time recruitment pipeline, department internships, and workforce onboarding"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/careers"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:hover:bg-[#18181B]"
            >
              <Globe className="h-4 w-4 text-indigo-600 dark:text-[#818CF8]" /> Careers Portal
            </a>
            <a
              href="/internship-portal"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-700"
            >
              <GraduationCap className="h-4 w-4" /> Intern Management
            </a>
          </div>
        }
      />

      {/* Standalone Portal Entry Points */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <a
          href="/careers"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs transition hover:border-indigo-400 dark:border-[#27272A] dark:bg-[#121215] dark:hover:border-[#818CF8]/50"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-[#60A5FA]">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">Careers Portal</h2>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Public job &amp; internship application website for external candidates.
              </p>
            </div>
          </div>
          <span className="shrink-0 text-xs font-medium text-indigo-600 dark:text-[#818CF8]">Open ↗</span>
        </a>

        <a
          href="/internship-portal"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between gap-4 rounded-xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50/70 via-white to-white p-4 shadow-xs transition hover:border-indigo-400 dark:border-[#27272A] dark:from-[#161622] dark:via-[#121215] dark:to-[#121215] dark:hover:border-[#818CF8]/50"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">Intern Management</h2>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Manage company interns, mentors, assigned tasks, daily work reports, submissions, and internship performance.
              </p>
            </div>
          </div>
          <span className="shrink-0 text-xs font-medium text-indigo-600 dark:text-[#818CF8]">Open ↗</span>
        </a>
      </div>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <DashboardCard
          title="Total Applications"
          value={kpis.totalCandidates.value}
          trend={kpis.totalCandidates.trend}
          icon={Users}
          accentColor="indigo"
          onClick={() => navigate('/candidates')}
        />
        <DashboardCard
          title="Website Applications"
          value={kpis.websiteApplications?.value ?? 0}
          icon={Globe}
          accentColor="emerald"
          onClick={() => navigate('/candidates?source=website')}
        />
        <DashboardCard
          title="Manual Candidates"
          value={kpis.manualCandidates?.value ?? 0}
          icon={UserPlus}
          accentColor="sky"
          onClick={() => navigate('/candidates?source=manual')}
        />
        <DashboardCard
          title="Pending Applications"
          value={kpis.pendingApplications?.value ?? 0}
          icon={Inbox}
          accentColor="amber"
          onClick={() => navigate('/candidates')}
        />
        <DashboardCard
          title="Active Job Openings"
          value={kpis.activeJobOpenings.value}
          icon={Briefcase}
          accentColor="sky"
          onClick={() => navigate('/jobs?status=open')}
        />
        <DashboardCard
          title="Upcoming Interviews"
          value={kpis.upcomingInterviews.value}
          icon={CalendarClock}
          accentColor="violet"
          onClick={() => navigate('/interviews?tab=upcoming')}
        />
        <DashboardCard
          title="Active Interns"
          value={kpis.activeInterns.value}
          icon={GraduationCap}
          accentColor="emerald"
          onClick={() => navigate('/internships?status=Active')}
        />
        <DashboardCard
          title="Completed Internships"
          value={kpis.completedInternships.value}
          icon={Award}
          accentColor="indigo"
          onClick={() => navigate('/internships?status=Completed')}
        />
        <DashboardCard
          title="Total Employees"
          value={kpis.totalEmployees.value}
          icon={UserCheck}
          accentColor="emerald"
          onClick={() => navigate('/employees')}
        />
        <DashboardCard
          title="Pending Onboarding"
          value={kpis.pendingOnboarding.value}
          icon={ClipboardList}
          accentColor="amber"
          onClick={() => navigate('/employees?status=Onboarding')}
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* A. Recruitment Pipeline */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
          <h2
            data-typo="section-title"
            className="mb-4 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]"
          >
            Recruitment Pipeline
          </h2>
          <ScrollChartContainer className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.recruitmentPipeline}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} vertical={false} />
                <XAxis dataKey="stage" tick={chart.tickStyle} axisLine={{ stroke: chart.gridStroke }} tickLine={false} />
                <YAxis allowDecimals={false} tick={chart.tickStyle} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={chart.tooltipContentStyle}
                  itemStyle={chart.tooltipItemStyle}
                  labelStyle={chart.tooltipLabelStyle}
                  cursor={{ fill: chart.cursorFill }}
                />
                <Bar dataKey="count" name="Candidates" fill={chart.colors.primary} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ScrollChartContainer>
        </div>

        {/* B. Department-wise Active Interns */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
          <h2
            data-typo="section-title"
            className="mb-4 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]"
          >
            Department-wise Active Interns
          </h2>
          {data.departmentActiveInterns?.length ? (
            <ScrollChartContainer className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.departmentActiveInterns}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} vertical={false} />
                  <XAxis dataKey="code" tick={chart.tickStyle} axisLine={{ stroke: chart.gridStroke }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={chart.tickStyle} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={chart.tooltipContentStyle}
                    itemStyle={chart.tooltipItemStyle}
                    labelStyle={chart.tooltipLabelStyle}
                    cursor={{ fill: chart.cursorFill }}
                    formatter={(value) => [value, 'Active Interns']}
                    labelFormatter={(label, payload) => payload?.[0]?.payload?.name || label}
                  />
                  <Bar dataKey="count" name="Active Interns" fill={chart.colors.success} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ScrollChartContainer>
          ) : (
            <EmptyState title="No departments" description="Add departments to see intern distribution." />
          )}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* C. Hiring Trends */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none lg:col-span-2">
          <h2
            data-typo="section-title"
            className="mb-4 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]"
          >
            Monthly Hiring Trends (Last 6 Months)
          </h2>
          <ScrollChartContainer className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.hiringTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} vertical={false} />
                <XAxis dataKey="month" tick={chart.tickStyle} axisLine={{ stroke: chart.gridStroke }} tickLine={false} />
                <YAxis allowDecimals={false} tick={chart.tickStyle} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={chart.tooltipContentStyle}
                  itemStyle={chart.tooltipItemStyle}
                  labelStyle={chart.tooltipLabelStyle}
                />
                <Legend wrapperStyle={chart.legendStyle} />
                <Line type="monotone" dataKey="candidates" name="Candidates" stroke={chart.colors.primary} strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="interviews" name="Interviews" stroke={chart.colors.info} strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="hires" name="Hires" stroke={chart.colors.success} strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </ScrollChartContainer>
        </div>

        {/* D. Internship Overview */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
          <h2
            data-typo="section-title"
            className="mb-4 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]"
          >
            Internship Overview
          </h2>
          <ScrollChartContainer className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.internshipOverview}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="45%"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={3}
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                >
                  {data.internshipOverview.map((entry, index) => (
                    <Cell key={entry.status} fill={pieColors[index % pieColors.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={chart.tooltipContentStyle}
                  itemStyle={chart.tooltipItemStyle}
                  labelStyle={chart.tooltipLabelStyle}
                />
                <Legend wrapperStyle={chart.legendStyle} />
              </PieChart>
            </ResponsiveContainer>
          </ScrollChartContainer>
        </div>
      </div>

      {/* Recent Applications */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
        <div className="mb-4 flex items-center justify-between">
          <h2
            data-typo="section-title"
            className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]"
          >
            Recent Applications
          </h2>
          <button
            type="button"
            onClick={() => navigate('/candidates')}
            className="text-xs font-medium text-indigo-600 hover:underline dark:text-[#818CF8]"
          >
            View all applications
          </button>
        </div>
        {!data.recentApplications?.length ? (
          <EmptyState
            title="No applications yet"
            description="New online and manual applications will appear here."
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#27272A]">
            {data.recentApplications.map((app) => (
              <div
                key={app._id}
                onClick={() => navigate(`/candidates/${app._id}`)}
                className="flex cursor-pointer flex-col justify-between gap-2 py-3 transition hover:bg-slate-50/70 dark:hover:bg-[#18181B]/60 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                    {app.fullName}{' '}
                    <span className="font-mono text-xs text-indigo-600 dark:text-[#818CF8]">
                      ({app.candidateCode})
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                    {app.jobId?.title || 'Position'} · {app.departmentId?.name || ''} ·{' '}
                    {app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    status={
                      app.emailVerified
                        ? 'Verified'
                        : app.emailVerificationStatus || 'Not Verified'
                    }
                  />
                  <StatusBadge
                    status={app.source === 'website' ? 'Applied Online' : 'Manually Added'}
                  />
                  <StatusBadge status={app.stage} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Row: Upcoming Interviews & Recent Activities */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
          <div className="mb-4 flex items-center justify-between">
            <h2
              data-typo="section-title"
              className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]"
            >
              Upcoming Interviews
            </h2>
            <button
              type="button"
              onClick={() => navigate('/interviews')}
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-[#818CF8]"
            >
              View all
            </button>
          </div>
          {!data.upcomingInterviews?.length ? (
            <EmptyState
              title="No upcoming interviews"
              description="Schedule an interview from a candidate profile or the Interviews page."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#27272A]">
              {data.upcomingInterviews.map((int) => (
                <div key={int._id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                      {int.candidateId?.fullName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                      {int.roundName} · Interviewer: {int.interviewerId?.name}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium text-slate-700 dark:text-[#F1F5F9]">
                      {new Date(int.scheduledAt).toLocaleDateString()}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-[#71717A]">
                      {new Date(int.scheduledAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
          <div className="mb-4 flex items-center justify-between">
            <h2
              data-typo="section-title"
              className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]"
            >
              Recent Activities
            </h2>
            <button
              type="button"
              onClick={() => navigate('/activity-logs')}
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-[#818CF8]"
            >
              Audit trail
            </button>
          </div>
          {!data.recentActivities?.length ? (
            <EmptyState
              icon={Activity}
              title="No recent activity"
              description="System actions will be logged automatically."
            />
          ) : (
            <div className="space-y-3">
              {data.recentActivities.map((act) => (
                <div key={act._id} className="flex items-start justify-between gap-3 text-xs">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-[#F1F5F9]">
                      {act.actorName}
                    </span>{' '}
                    <span className="text-slate-500 dark:text-[#A1A1AA]">
                      performed{' '}
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-indigo-600 dark:bg-[#18181B] dark:text-[#818CF8]">
                        {act.action}
                      </code>
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400 dark:text-[#71717A]">
                    {new Date(act.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
