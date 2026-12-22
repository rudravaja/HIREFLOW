import mongoose from 'mongoose';
import { Candidate, CANDIDATE_STAGES } from '../models/Candidate.js';
import { Interview } from '../models/Interview.js';
import { Feedback } from '../models/Feedback.js';
import { Internship } from '../models/Internship.js';
import { Employee } from '../models/Employee.js';
import { Onboarding } from '../models/Onboarding.js';
import { Department } from '../models/Department.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const getReports = asyncHandler(async (req, res) => {
  const { dateFrom, dateTo, departmentId } = req.query;

  const dateFilter = {};
  if (dateFrom) dateFilter.$gte = new Date(dateFrom);
  if (dateTo) {
    const end = new Date(dateTo);
    end.setHours(23, 59, 59, 999);
    dateFilter.$lte = end;
  }

  const candMatch = { isArchived: false };
  if (departmentId) candMatch.departmentId = new mongoose.Types.ObjectId(departmentId);
  if (dateFrom || dateTo) candMatch.appliedAt = dateFilter;

  const intMatch = {};
  if (departmentId) intMatch.departmentId = new mongoose.Types.ObjectId(departmentId);
  if (dateFrom || dateTo) intMatch.scheduledAt = dateFilter;

  const internMatch = {};
  if (departmentId) internMatch.departmentId = new mongoose.Types.ObjectId(departmentId);
  if (dateFrom || dateTo) internMatch.startDate = dateFilter;

  const empMatch = {};
  if (departmentId) empMatch.departmentId = new mongoose.Types.ObjectId(departmentId);
  if (dateFrom || dateTo) empMatch.joiningDate = dateFilter;

  const [
    departments,
    candsByDept,
    candsByStage,
    interviewsByMonth,
    feedbackSummary,
    activeInternsByDept,
    completedInternsByDept,
    totalCompletedInternships,
    convertedInternships,
    empsByDept,
    onboardingStats,
  ] = await Promise.all([
    Department.find({ isActive: true }).select('name code').sort({ name: 1 }).lean(),
    Candidate.aggregate([
      { $match: candMatch },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } },
    ]),
    Candidate.aggregate([
      { $match: candMatch },
      { $group: { _id: '$stage', count: { $sum: 1 } } },
    ]),
    Interview.aggregate([
      { $match: intMatch },
      {
        $group: {
          _id: { year: { $year: '$scheduledAt' }, month: { $month: '$scheduledAt' } },
          total: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
    Feedback.aggregate([
      {
        $group: {
          _id: '$recommendation',
          count: { $sum: 1 },
        },
      },
    ]),
    Internship.aggregate([
      { $match: { ...internMatch, status: 'Active' } },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } },
    ]),
    Internship.aggregate([
      { $match: { ...internMatch, status: 'Completed' } },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } },
    ]),
    Internship.countDocuments({ ...internMatch, status: 'Completed' }),
    Employee.countDocuments({ ...empMatch, internshipId: { $ne: null } }),
    Employee.aggregate([
      { $match: empMatch },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } },
    ]),
    Onboarding.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const toMap = (arr) => new Map(arr.map((x) => [String(x._id), x.count]));
  const cDeptMap = toMap(candsByDept);
  const aiDeptMap = toMap(activeInternsByDept);
  const ciDeptMap = toMap(completedInternsByDept);
  const eDeptMap = toMap(empsByDept);

  const departmentBreakdown = departments.map((d) => {
    const id = String(d._id);
    return {
      departmentId: d._id,
      name: d.name,
      code: d.code,
      candidates: cDeptMap.get(id) || 0,
      activeInterns: aiDeptMap.get(id) || 0,
      completedInternships: ciDeptMap.get(id) || 0,
      employees: eDeptMap.get(id) || 0,
    };
  });

  const stageMap = new Map(candsByStage.map((s) => [s._id, s.count]));
  const candidatesByStage = CANDIDATE_STAGES.map((stage) => ({
    stage,
    count: stageMap.get(stage) || 0,
  }));

  const totalFeedbacks = feedbackSummary.reduce((acc, f) => acc + f.count, 0);
  const positiveFeedbacks = feedbackSummary
    .filter((f) => f._id === 'Strong Hire' || f._id === 'Hire')
    .reduce((acc, f) => acc + f.count, 0);

  const interviewSuccessRate =
    totalFeedbacks > 0 ? Number(((positiveFeedbacks / totalFeedbacks) * 100).toFixed(1)) : null;

  const conversionRate =
    totalCompletedInternships > 0
      ? Number(((convertedInternships / totalCompletedInternships) * 100).toFixed(1))
      : null;

  const totalOnboardings = onboardingStats.reduce((acc, o) => acc + o.count, 0);
  const completedOnboardings =
    onboardingStats.find((o) => o._id === 'Completed')?.count || 0;
  const onboardingCompletionRate =
    totalOnboardings > 0
      ? Number(((completedOnboardings / totalOnboardings) * 100).toFixed(1))
      : null;

  const monthlyInterviews = interviewsByMonth.map((m) => ({
    month: `${m._id.year}-${String(m._id.month).padStart(2, '0')}`,
    total: m.total,
    completed: m.completed,
  }));

  return sendSuccess(res, {
    data: {
      departmentBreakdown,
      candidatesByStage,
      monthlyInterviews,
      rates: {
        interviewSuccessRate,
        totalFeedbacks,
        internshipConversionRate: conversionRate,
        totalCompletedInternships,
        convertedInternships,
        onboardingCompletionRate,
        totalOnboardings,
        completedOnboardings,
      },
    },
  });
});
