import { Candidate, CANDIDATE_STAGES } from '../models/Candidate.js';
import { Job } from '../models/Job.js';
import { Interview } from '../models/Interview.js';
import { Internship } from '../models/Internship.js';
import { Employee } from '../models/Employee.js';
import { Onboarding } from '../models/Onboarding.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Department } from '../models/Department.js';
import { Feedback } from '../models/Feedback.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

const calcTrend = (current, previous) => {
  if (!previous || previous === 0) return null; // Never fabricate percentages when historical data is unavailable
  const diff = ((current - previous) / previous) * 100;
  return Number(diff.toFixed(1));
};

export const getDashboardStats = asyncHandler(async (req, res) => {
  const now = new Date();

  const userRoles =
    Array.isArray(req.user.roles) && req.user.roles.length > 0
      ? req.user.roles
      : [req.user.role];
  const requestedView = String(req.query?.viewRole || '').trim().toLowerCase();
  const isPrivilegedMain = userRoles.includes('admin') || userRoles.includes('recruiter');
  const showInterviewerDashboard =
    (requestedView === 'interviewer' && userRoles.includes('interviewer')) ||
    (!isPrivilegedMain && userRoles.includes('interviewer'));

  if (showInterviewerDashboard) {
    const [assignedCandidates, upcomingInterviews, completedInterviews, submittedFeedback] =
      await Promise.all([
        Interview.distinct('candidateId', { interviewerId: req.user._id }),
        Interview.find({
          interviewerId: req.user._id,
          status: 'scheduled',
          scheduledAt: { $gte: now },
        })
          .populate('candidateId', 'candidateCode fullName email stage')
          .populate('jobId', 'title')
          .sort({ scheduledAt: 1 })
          .limit(8)
          .lean(),
        Interview.countDocuments({ interviewerId: req.user._id, status: 'completed' }),
        Feedback.countDocuments({ interviewerId: req.user._id }),
      ]);

    const pendingFeedback = await Interview.countDocuments({
      interviewerId: req.user._id,
      status: { $in: ['scheduled', 'completed'] },
      scheduledAt: { $lte: now },
    }).then(async () => {
      const myInterviews = await Interview.find({
        interviewerId: req.user._id,
        status: { $ne: 'cancelled' },
        scheduledAt: { $lte: now },
      })
        .select('_id')
        .lean();
      const myIds = myInterviews.map((i) => i._id);
      const fbCount = await Feedback.countDocuments({ interviewId: { $in: myIds } });
      return Math.max(0, myIds.length - fbCount);
    });

    return sendSuccess(res, {
      data: {
        role: 'interviewer',
        kpis: {
          assignedCandidates: assignedCandidates.length,
          upcomingInterviews: upcomingInterviews.length,
          completedInterviews,
          submittedFeedback,
          pendingFeedback,
        },
        upcomingInterviews,
      },
    });
  }

  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

  const [
    totalCandidates,
    websiteApplications,
    manualCandidates,
    pendingApplications,
    candCurr30,
    candPrev30,
    activeJobs,
    upcomingInterviewsCount,
    activeInterns,
    completedInternships,
    totalEmployees,
    pendingOnboarding,
    pipelineAgg,
    departments,
    deptInternAgg,
    internshipStatusAgg,
    upcomingInterviews,
    recentApplications,
    recentActivities,
  ] = await Promise.all([
    Candidate.countDocuments({ isArchived: false }),
    Candidate.countDocuments({ isArchived: false, source: 'website' }),
    Candidate.countDocuments({ isArchived: false, source: { $ne: 'website' } }),
    Candidate.countDocuments({ isArchived: false, stage: 'Applied' }),
    Candidate.countDocuments({ isArchived: false, createdAt: { $gte: thirtyDaysAgo } }),
    Candidate.countDocuments({
      isArchived: false,
      createdAt: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo },
    }),
    Job.countDocuments({ status: 'open' }),
    Interview.countDocuments({ status: 'scheduled', scheduledAt: { $gte: now } }),
    Internship.countDocuments({ status: 'Active' }),
    Internship.countDocuments({ status: 'Completed' }),
    Employee.countDocuments({ status: { $in: ['Onboarding', 'Active'] } }),
    Onboarding.countDocuments({ status: { $in: ['Pending', 'In Progress'] } }),
    Candidate.aggregate([
      { $match: { isArchived: false } },
      { $group: { _id: '$stage', count: { $sum: 1 } } },
    ]),
    Department.find({ isActive: true }).select('name code').sort({ name: 1 }).lean(),
    Internship.aggregate([
      { $match: { status: 'Active' } },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } },
    ]),
    Internship.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Interview.find({ status: 'scheduled', scheduledAt: { $gte: now } })
      .populate('candidateId', 'candidateCode fullName email')
      .populate('jobId', 'title')
      .populate('interviewerId', 'name')
      .sort({ scheduledAt: 1 })
      .limit(6)
      .lean(),
    Candidate.find({ isArchived: false })
      .populate('jobId', 'title employmentType')
      .populate('departmentId', 'name code')
      .sort({ appliedAt: -1, createdAt: -1 })
      .limit(6)
      .lean(),
    ActivityLog.find().sort({ createdAt: -1 }).limit(10).lean(),
  ]);

  const pipelineMap = new Map(pipelineAgg.map((p) => [p._id, p.count]));
  const recruitmentPipeline = CANDIDATE_STAGES.map((stage) => ({
    stage,
    count: pipelineMap.get(stage) || 0,
  }));

  const deptInternMap = new Map(deptInternAgg.map((d) => [String(d._id), d.count]));
  const departmentActiveInterns = departments.map((dept) => ({
    departmentId: dept._id,
    name: dept.name,
    code: dept.code,
    count: deptInternMap.get(String(dept._id)) || 0,
  }));

  const internStatusMap = new Map(internshipStatusAgg.map((i) => [i._id, i.count]));
  const internshipOverview = ['Active', 'Upcoming', 'Completed', 'Terminated'].map((status) => ({
    status,
    count: internStatusMap.get(status) || 0,
  }));

  // Monthly hiring trends (last 6 months)
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const [candMonthly, intMonthly, hireMonthly] = await Promise.all([
    Candidate.aggregate([
      { $match: { isArchived: false, appliedAt: { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: { year: { $year: '$appliedAt' }, month: { $month: '$appliedAt' } },
          count: { $sum: 1 },
        },
      },
    ]),
    Interview.aggregate([
      { $match: { scheduledAt: { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: { year: { $year: '$scheduledAt' }, month: { $month: '$scheduledAt' } },
          count: { $sum: 1 },
        },
      },
    ]),
    Candidate.aggregate([
      { $match: { isArchived: false, stage: 'Hired', updatedAt: { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: { year: { $year: '$updatedAt' }, month: { $month: '$updatedAt' } },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const toMonthKey = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
  const cMonthMap = new Map(candMonthly.map((d) => [toMonthKey(d._id.year, d._id.month), d.count]));
  const iMonthMap = new Map(intMonthly.map((d) => [toMonthKey(d._id.year, d._id.month), d.count]));
  const hMonthMap = new Map(hireMonthly.map((d) => [toMonthKey(d._id.year, d._id.month), d.count]));

  const hiringTrends = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = toMonthKey(d.getFullYear(), d.getMonth() + 1);
    const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
    hiringTrends.push({
      month: label,
      candidates: cMonthMap.get(key) || 0,
      interviews: iMonthMap.get(key) || 0,
      hires: hMonthMap.get(key) || 0,
    });
  }

  const effectiveExecutiveRole =
    requestedView && ['admin', 'recruiter'].includes(requestedView) && userRoles.includes(requestedView)
      ? requestedView
      : userRoles.includes('admin')
      ? 'admin'
      : 'recruiter';

  return sendSuccess(res, {
    data: {
      role: effectiveExecutiveRole,
      kpis: {
        totalCandidates: { value: totalCandidates, trend: calcTrend(candCurr30, candPrev30) },
        websiteApplications: { value: websiteApplications, trend: null },
        manualCandidates: { value: manualCandidates, trend: null },
        pendingApplications: { value: pendingApplications, trend: null },
        activeJobOpenings: { value: activeJobs, trend: null },
        upcomingInterviews: { value: upcomingInterviewsCount, trend: null },
        activeInterns: { value: activeInterns, trend: null },
        completedInternships: { value: completedInternships, trend: null },
        totalEmployees: { value: totalEmployees, trend: null },
        pendingOnboarding: { value: pendingOnboarding, trend: null },
      },
      recruitmentPipeline,
      departmentActiveInterns,
      hiringTrends,
      internshipOverview,
      upcomingInterviews,
      recentApplications,
      recentActivities,
    },
  });
});
