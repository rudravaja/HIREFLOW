import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { Internship } from '../models/Internship.js';
import { InternTask } from '../models/InternTask.js';
import { TaskProgressUpdate } from '../models/TaskProgressUpdate.js';
import { TaskSubmission } from '../models/TaskSubmission.js';
import { DailyWorkLog } from '../models/DailyWorkLog.js';
import { InternEvaluation } from '../models/InternEvaluation.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Setting } from '../models/Setting.js';
import { User } from '../models/User.js';
import { Candidate } from '../models/Candidate.js';
import { Department } from '../models/Department.js';
import { InternshipPosition } from '../models/InternshipPosition.js';
import { getNextCode } from '../models/Counter.js';
import { getUserRoles } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { createNotification, notifyRoles } from '../services/notificationService.js';
import { recordActivity } from '../services/activityLogService.js';
import {
  uploadAttachmentFile,
  getLocalAttachmentPath,
  fetchCloudinaryResumeBuffer,
} from '../services/storageService.js';
import {
  sendEmail,
  buildMentorAssignmentEmail,
  buildInternTaskEventEmail,
  buildMentorTaskEventEmail,
} from '../services/emailService.js';

const getClientBaseUrl = () => env.clientUrl.split(',')[0].trim().replace(/\/$/, '');

const getLocalYMD = (date = new Date()) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const isTaskOverdue = (task) => {
  if (!task?.dueDate) return false;
  if (['Approved', 'Completed'].includes(task.status)) return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  // Treat a task as overdue only after the end of its due date (not at 00:00 on the due day itself)
  return getLocalYMD(due) < getLocalYMD(new Date());
};

const enrichTask = (t) => ({
  ...t,
  isOverdue: isTaskOverdue(t),
});

async function resolveInternInternship(user) {
  let internship = await Internship.findOne({ internUserId: user._id })
    .populate('candidateId', 'fullName email phone candidateCode')
    .populate({
      path: 'mentorId',
      select: 'name email designation avatarUrl departmentId',
      populate: { path: 'departmentId', select: 'name code' },
    })
    .populate('departmentId', 'name code')
    .populate('positionId', 'title')
    .sort({ createdAt: -1 })
    .lean();

  if (!internship && user.email) {
    const candidate = await Candidate.findOne({ email: user.email.toLowerCase() }).select('_id').lean();
    if (candidate) {
      const found = await Internship.findOne({ candidateId: candidate._id }).sort({ createdAt: -1 });
      if (found) {
        if (!found.internUserId) {
          found.internUserId = user._id;
          await found.save();
        }
        internship = await Internship.findById(found._id)
          .populate('candidateId', 'fullName email phone candidateCode')
          .populate({
            path: 'mentorId',
            select: 'name email designation avatarUrl departmentId',
            populate: { path: 'departmentId', select: 'name code' },
          })
          .populate('departmentId', 'name code')
          .populate('positionId', 'title')
          .lean();
      }
    }
  }
  return internship;
}

function getEffectivePortalRole(user, req = null) {
  const headerRole = String(
    req?.headers?.['x-hireflow-role'] || req?.query?.portalRole || req?.body?.portalRole || ''
  )
    .trim()
    .toLowerCase();
  const roles = getUserRoles(user);
  if (headerRole && ['guide', 'mentor', 'intern'].includes(headerRole) && roles.includes(headerRole)) {
    return headerRole;
  }
  if (roles.includes('guide')) return 'guide';
  if (roles.includes('mentor')) return 'mentor';
  if (roles.includes('intern')) return 'intern';
  return user?.role || '';
}

function assertInternshipAccess(user, internship, req = null) {
  if (!internship) throw new AppError('Internship record not found', 404);
  const role = getEffectivePortalRole(user, req);
  if (role === 'guide') return;
  if (role === 'mentor') {
    if (String(internship.mentorId?._id || internship.mentorId) !== String(user._id)) {
      throw new AppError('Access denied: this intern is not assigned to you', 403);
    }
    return;
  }
  if (role === 'intern') {
    if (String(internship.internUserId?._id || internship.internUserId) !== String(user._id)) {
      throw new AppError('Access denied: you can only view your own records', 403);
    }
    return;
  }
  throw new AppError('Access denied', 403);
}

async function uploadFilesFromReq(req) {
  if (!req.files || !req.files.length) return [];
  const uploaded = [];
  for (const file of req.files) {
    const item = await uploadAttachmentFile(file);
    if (item) uploaded.push(item);
  }
  return uploaded;
}

async function buildTaskScopeFilter(user, query = {}, req = null) {
  const filter = {};
  const role = getEffectivePortalRole(user, req);
  if (role === 'mentor') {
    const myInternships = await Internship.find({ mentorId: user._id }).select('_id').lean();
    filter.internshipId = { $in: myInternships.map((i) => i._id) };
  } else if (role === 'intern') {
    const myInternship = await resolveInternInternship(user);
    if (!myInternship) return { _id: null };
    filter.internshipId = myInternship._id;
  } else if (query.internshipId && mongoose.Types.ObjectId.isValid(query.internshipId)) {
    filter.internshipId = query.internshipId;
  }

  if (query.status) filter.status = query.status;
  if (query.priority) filter.priority = query.priority;
  if (query.search) {
    filter.$or = [
      { title: { $regex: query.search, $options: 'i' } },
      { taskCode: { $regex: query.search, $options: 'i' } },
    ];
  }
  return filter;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. DASHBOARDS (ADMIN, MENTOR, INTERN)
// ─────────────────────────────────────────────────────────────────────────────

export const getAdminOverview = asyncHandler(async (req, res) => {
  const [internships, tasks, dailyLogs, submissions, mentors, settings] = await Promise.all([
    Internship.find()
      .populate('candidateId', 'fullName email phone candidateCode')
      .populate('internUserId', 'name email avatarUrl isActive')
      .populate('mentorId', 'name email designation avatarUrl')
      .populate('departmentId', 'name code')
      .populate('positionId', 'title')
      .sort({ createdAt: -1 })
      .lean(),
    InternTask.find().lean(),
    DailyWorkLog.find().sort({ reportDate: -1 }).lean(),
    TaskSubmission.find().sort({ createdAt: -1 }).lean(),
    User.find({ role: { $in: ['mentor', 'admin'] }, isActive: true })
      .populate('departmentId', 'name code')
      .select('name email role designation avatarUrl departmentId')
      .sort({ name: 1 })
      .lean(),
    Setting.findOne({ key: 'global' }).lean(),
  ]);

  const enrichedTasks = tasks.map(enrichTask);
  const completedTasksCount = enrichedTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length;
  const overdueTasksCount = enrichedTasks.filter((t) => t.isOverdue).length;
  const activeTasksCount = enrichedTasks.filter((t) => !['Approved', 'Completed'].includes(t.status)).length;
  const pendingReviewsCount = submissions.filter((s) => s.reviewStatus === 'Pending Review').length;

  const internRows = internships.map((intern) => {
    const internTasks = enrichedTasks.filter((t) => String(t.internshipId) === String(intern._id));
    const completed = internTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length;
    const pending = internTasks.length - completed;
    const overdue = internTasks.filter((t) => t.isOverdue).length;
    const internLogs = dailyLogs.filter((l) => String(l.internshipId) === String(intern._id));
    const completionRate = internTasks.length > 0 ? Math.round((completed / internTasks.length) * 100) : 0;

    return {
      ...intern,
      metrics: {
        totalTasks: internTasks.length,
        completedTasks: completed,
        pendingTasks: pending,
        overdueTasks: overdue,
        completionRate,
        dailyLogsCount: internLogs.length,
        latestActivity: internLogs[0]?.updatedAt || internTasks[0]?.updatedAt || intern.updatedAt,
      },
    };
  });

  const mentorRows = mentors.map((m) => {
    const assigned = internships.filter((i) => String(i.mentorId?._id || i.mentorId) === String(m._id));
    const mTasks = enrichedTasks.filter((t) => String(t.mentorId) === String(m._id));
    const mCompleted = mTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length;
    return {
      ...m,
      assignedInternsCount: assigned.length,
      activeInternsCount: assigned.filter((a) => a.status === 'Active').length,
      totalTasksAssigned: mTasks.length,
      completedTasksCount: mCompleted,
      pendingReviewsCount: submissions.filter(
        (s) =>
          s.reviewStatus === 'Pending Review' &&
          assigned.some((a) => String(a._id) === String(s.internshipId))
      ).length,
    };
  });

  const dailyTrend = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const ymd = getLocalYMD(d);
    dailyTrend.push({
      date: ymd,
      day: d.toLocaleDateString('en-US', { weekday: 'short' }),
      reportsSubmitted: dailyLogs.filter((l) => l.reportDate === ymd && l.status !== 'Draft').length,
      tasksCompleted: enrichedTasks.filter(
        (t) => t.completedAt && getLocalYMD(new Date(t.completedAt)) === ymd
      ).length,
    });
  }

  const deptMap = new Map();
  for (const row of internRows) {
    const dName = row.departmentId?.name || 'Other';
    if (!deptMap.has(dName)) {
      deptMap.set(dName, { department: dName, interns: 0, totalTasks: 0, completedTasks: 0 });
    }
    const entry = deptMap.get(dName);
    entry.interns += 1;
    entry.totalTasks += row.metrics.totalTasks;
    entry.completedTasks += row.metrics.completedTasks;
  }
  const departmentPerformance = Array.from(deptMap.values()).map((d) => ({
    ...d,
    completionRate: d.totalTasks > 0 ? Math.round((d.completedTasks / d.totalTasks) * 100) : 0,
  }));

  return sendSuccess(res, {
    data: {
      kpis: {
        totalInterns: internships.filter((i) => i.status !== 'Discontinued').length,
        activeInterns: internships.filter((i) => i.status === 'Active').length,
        upcomingInterns: internships.filter((i) => i.status === 'Upcoming').length,
        completedInternships: internships.filter((i) => i.status === 'Completed').length,
        fullTimeConversions: internships.filter(
          (i) => i.status === 'Converted to Full-Time' || i.completionReview?.outcome === 'convert'
        ).length,
        totalMentors: mentors.filter((m) => m.role === 'mentor').length || mentors.length,
        unassignedInterns: internships.filter((i) => i.status !== 'Discontinued' && !i.mentorId).length,
        activeTasks: activeTasksCount,
        pendingReviews: pendingReviewsCount,
        overdueTasks: overdueTasksCount,
        completedTasks: completedTasksCount,
        dailyReportsSubmitted: dailyLogs.filter((l) => l.status !== 'Draft').length,
      },
      maxInternsPerMentor: settings?.maxInternsPerMentor || 0,
      interns: internRows,
      mentors: mentorRows,
      dailyTrend,
      departmentPerformance,
    },
  });
});

export const getInternFullProfile = asyncHandler(async (req, res) => {
  const { internshipId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(internshipId)) {
    throw new AppError('Invalid internship ID', 400);
  }

  const internship = await Internship.findById(internshipId)
    .populate('candidateId', 'fullName email phone candidateCode education college skills location source')
    .populate('internUserId', 'name email avatarUrl lastLoginAt')
    .populate('mentorId', 'name email designation avatarUrl')
    .populate('departmentId', 'name code')
    .populate('positionId', 'title')
    .lean();

  assertInternshipAccess(req.user, internship, req);

  const [tasks, progressUpdates, submissions, dailyLogs, evaluations, activityLogs] = await Promise.all([
    InternTask.find({ internshipId }).populate('mentorId', 'name').sort({ dueDate: -1 }).lean(),
    TaskProgressUpdate.find({ internshipId }).populate('taskId', 'taskCode title').sort({ createdAt: -1 }).lean(),
    TaskSubmission.find({ internshipId })
      .populate('taskId', 'taskCode title')
      .populate('reviewedBy', 'name')
      .sort({ createdAt: -1 })
      .lean(),
    DailyWorkLog.find({ internshipId }).populate('reviewedBy', 'name').sort({ reportDate: -1 }).lean(),
    InternEvaluation.find({ internshipId }).populate('mentorId', 'name designation').sort({ createdAt: -1 }).lean(),
    ActivityLog.find({
      $or: [
        { entityType: 'Internship', entityId: internship._id },
        { entityType: 'InternTask', 'metadata.internshipId': String(internship._id) },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
  ]);

  const enrichedTasks = tasks.map(enrichTask);
  const completedTasks = enrichedTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length;
  const onTimeCount = enrichedTasks.filter(
    (t) => ['Approved', 'Completed'].includes(t.status) && t.completedAt && new Date(t.completedAt) <= new Date(t.dueDate)
  ).length;
  const approvedSubs = submissions.filter((s) => s.reviewStatus === 'Approved').length;
  const revisionSubs = submissions.filter((s) => s.reviewStatus === 'Revision Requested').length;
  const totalTimeLogged = dailyLogs.reduce((sum, l) => sum + (Number(l.timeSpentHours) || 0), 0);
  const technologies = Array.from(new Set(dailyLogs.flatMap((l) => l.technologiesUsed || [])));
  const avgEvaluationScore =
    evaluations.length > 0
      ? Number((evaluations.reduce((s, e) => s + Number(e.overallScore || 0), 0) / evaluations.length).toFixed(2))
      : null;

  return sendSuccess(res, {
    data: {
      internship,
      tasks: enrichedTasks,
      progressUpdates,
      submissions,
      dailyLogs,
      evaluations,
      activityLogs,
      analytics: {
        totalTasks: enrichedTasks.length,
        completedTasks,
        overdueTasks: enrichedTasks.filter((t) => t.isOverdue).length,
        completionRate: enrichedTasks.length > 0 ? Math.round((completedTasks / enrichedTasks.length) * 100) : 0,
        onTimeRate: completedTasks > 0 ? Math.round((onTimeCount / completedTasks) * 100) : 0,
        approvalRate: approvedSubs + revisionSubs > 0 ? Math.round((approvedSubs / (approvedSubs + revisionSubs)) * 100) : 0,
        revisionCount: revisionSubs,
        totalLogs: dailyLogs.filter((l) => l.status !== 'Draft').length,
        totalTimeLogged,
        technologiesLearned: technologies,
        avgEvaluationScore,
      },
    },
  });
});

export const getMentorDashboard = asyncHandler(async (req, res) => {
  const internshipFilter = getEffectivePortalRole(req.user, req) === 'admin' ? {} : { mentorId: req.user._id };
  const internships = await Internship.find(internshipFilter)
    .populate('candidateId', 'fullName email phone candidateCode')
    .populate('internUserId', 'name email avatarUrl')
    .populate('departmentId', 'name code')
    .populate('positionId', 'title')
    .sort({ createdAt: -1 })
    .lean();

  const internshipIds = internships.map((i) => i._id);
  const [tasks, pendingSubmissions, pendingDailyLogs] = await Promise.all([
    InternTask.find({ internshipId: { $in: internshipIds } })
      .populate('internId', 'name email avatarUrl')
      .sort({ dueDate: 1 })
      .lean(),
    TaskSubmission.find({ internshipId: { $in: internshipIds }, reviewStatus: 'Pending Review' })
      .populate('taskId', 'taskCode title priority')
      .populate('internId', 'name email avatarUrl')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    DailyWorkLog.find({ internshipId: { $in: internshipIds }, status: 'Submitted' })
      .populate('internId', 'name email avatarUrl')
      .sort({ reportDate: -1 })
      .limit(10)
      .lean(),
  ]);

  const enrichedTasks = tasks.map(enrichTask);
  const internCards = internships.map((intern) => {
    const tList = enrichedTasks.filter((t) => String(t.internshipId) === String(intern._id));
    const completed = tList.filter((t) => ['Approved', 'Completed'].includes(t.status)).length;
    const active = tList.length - completed;
    const progress = tList.length > 0 ? Math.round((completed / tList.length) * 100) : 0;
    return {
      ...intern,
      metrics: {
        totalTasks: tList.length,
        activeTasks: active,
        completedTasks: completed,
        overallProgress: progress,
      },
    };
  });

  return sendSuccess(res, {
    data: {
      kpis: {
        totalAssignedInterns: internships.length,
        activeInterns: internships.filter((i) => i.status === 'Active').length,
        tasksAssigned: enrichedTasks.length,
        tasksInProgress: enrichedTasks.filter((t) => ['Accepted', 'In Progress', 'Resubmitted'].includes(t.status)).length,
        pendingReviews: pendingSubmissions.length,
        completedTasks: enrichedTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length,
        overdueTasks: enrichedTasks.filter((t) => t.isOverdue).length,
      },
      internships: internCards,
      pendingSubmissions,
      pendingDailyLogs,
    },
  });
});

export const getInternDashboard = asyncHandler(async (req, res) => {
  const internship = await resolveInternInternship(req.user);
  if (!internship) {
    return sendSuccess(res, {
      data: {
        internship: null,
        kpis: {
          totalAssignedTasks: 0,
          pendingTasks: 0,
          inProgressTasks: 0,
          submittedTasks: 0,
          completedTasks: 0,
          overdueTasks: 0,
        },
        upcomingDeadlines: [],
        recentFeedback: [],
        recentEvaluations: [],
      },
    });
  }

  const [tasks, reviewedSubmissions, reviewedLogs, evaluations] = await Promise.all([
    InternTask.find({ internshipId: internship._id })
      .populate('mentorId', 'name email designation avatarUrl')
      .sort({ dueDate: 1 })
      .lean(),
    TaskSubmission.find({
      internshipId: internship._id,
      reviewStatus: { $in: ['Approved', 'Revision Requested'] },
    })
      .populate('taskId', 'taskCode title')
      .populate('reviewedBy', 'name')
      .sort({ reviewedAt: -1 })
      .limit(5)
      .lean(),
    DailyWorkLog.find({
      internshipId: internship._id,
      mentorComment: { $ne: '' },
    })
      .populate('reviewedBy', 'name')
      .sort({ reviewedAt: -1 })
      .limit(5)
      .lean(),
    InternEvaluation.find({ internshipId: internship._id })
      .populate('mentorId', 'name designation')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const enrichedTasks = tasks.map(enrichTask);
  const upcomingDeadlines = enrichedTasks
    .filter((t) => !['Approved', 'Completed'].includes(t.status))
    .slice(0, 6);

  const recentActivity = [
    ...enrichedTasks.flatMap((t) =>
      (t.history || []).map((h, idx) => ({
        id: `${t._id}-h-${idx}`,
        title: `${t.taskCode} · ${t.title}`,
        detail: h.details || h.action,
        at: h.createdAt || t.updatedAt,
        taskId: t._id,
      }))
    ),
    ...reviewedSubmissions.map((s) => ({
      id: `sub-${s._id}`,
      title: `${s.taskId?.taskCode || ''} · ${s.reviewStatus}`,
      detail: s.mentorFeedback,
      at: s.reviewedAt || s.updatedAt,
      taskId: s.taskId?._id,
    })),
  ]
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 6);

  const recentFeedback = [
    ...reviewedSubmissions.map((s) => ({
      id: s._id,
      kind: 'submission',
      title: `${s.taskId?.taskCode || ''} · ${s.taskId?.title || 'Task Submission'}`,
      status: s.reviewStatus,
      comment: s.mentorFeedback,
      by: s.reviewedBy?.name || 'Mentor',
      at: s.reviewedAt || s.updatedAt,
      taskId: s.taskId?._id,
    })),
    ...reviewedLogs.map((l) => ({
      id: l._id,
      kind: 'daily_log',
      title: `Daily Log · ${l.reportDate}`,
      status: l.status,
      comment: l.mentorComment,
      by: l.reviewedBy?.name || 'Mentor',
      at: l.reviewedAt || l.updatedAt,
    })),
  ]
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 6);

  return sendSuccess(res, {
    data: {
      internship,
      kpis: {
        totalAssignedTasks: enrichedTasks.length,
        pendingTasks: enrichedTasks.filter((t) => ['Assigned', 'Revision Requested'].includes(t.status)).length,
        inProgressTasks: enrichedTasks.filter((t) => ['Accepted', 'In Progress'].includes(t.status)).length,
        submittedTasks: enrichedTasks.filter((t) => ['Submitted for Review', 'Resubmitted'].includes(t.status)).length,
        completedTasks: enrichedTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length,
        overdueTasks: enrichedTasks.filter((t) => t.isOverdue).length,
      },
      tasks: enrichedTasks,
      upcomingDeadlines,
      recentActivity,
      recentFeedback,
      recentEvaluations: evaluations,
    },
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. MENTOR MANAGEMENT & ASSIGNMENT
// ─────────────────────────────────────────────────────────────────────────────

export const listMentors = asyncHandler(async (req, res) => {
  const [mentors, internships, settings] = await Promise.all([
    User.find({
      $or: [{ role: { $in: ['mentor', 'admin'] } }, { roles: { $in: ['mentor', 'admin'] } }],
      isActive: true,
    })
      .populate('departmentId', 'name code')
      .select('name email role roles designation avatarUrl departmentId')
      .sort({ name: 1 })
      .lean(),
    Internship.find().select('mentorId status').lean(),
    Setting.findOne({ key: 'global' }).lean(),
  ]);

  const data = mentors.map((m) => {
    const assigned = internships.filter((i) => String(i.mentorId) === String(m._id));
    return {
      ...m,
      assignedInternsCount: assigned.length,
      activeInternsCount: assigned.filter((a) => a.status === 'Active').length,
    };
  });

  return sendSuccess(res, {
    data: {
      mentors: data,
      maxInternsPerMentor: settings?.maxInternsPerMentor || 0,
    },
  });
});

export const assignMentor = asyncHandler(async (req, res) => {
  const { internshipId } = req.params;
  const { mentorId } = req.body;

  const internship = await Internship.findById(internshipId)
    .populate('candidateId', 'fullName email')
    .populate('departmentId', 'name')
    .populate('positionId', 'title');
  if (!internship) throw new AppError('Internship not found', 404);

  const previousMentorId = internship.mentorId ? String(internship.mentorId) : null;

  if (!mentorId) {
    internship.mentorId = null;
    await internship.save();
    await recordActivity({
      actor: req.user,
      action: 'MENTOR_UNASSIGNED',
      entityType: 'Internship',
      entityId: internship._id,
      oldValue: { mentorId: previousMentorId },
      newValue: { mentorId: null },
    });
    return sendSuccess(res, { message: 'Mentor assignment removed', data: internship });
  }

  const mentor = await User.findById(mentorId).select('name email role roles isActive designation').lean();
  const mentorRoles = getUserRoles(mentor);
  if (!mentor || !mentor.isActive || !mentorRoles.some((r) => ['mentor', 'admin'].includes(r))) {
    throw new AppError('Selected user is not an active eligible mentor account', 400);
  }

  const settings = await Setting.findOne({ key: 'global' }).lean();
  const limit = settings?.maxInternsPerMentor || 0;
  if (limit > 0 && previousMentorId !== String(mentor._id)) {
    const activeCount = await Internship.countDocuments({
      mentorId: mentor._id,
      status: { $in: ['Active', 'Upcoming', 'On Leave'] },
    });
    if (activeCount >= limit) {
      throw new AppError(`Mentor workload limit reached (${limit} active interns max)`, 400);
    }
  }

  internship.mentorId = mentor._id;
  await internship.save();

  await recordActivity({
    actor: req.user,
    action: previousMentorId ? 'MENTOR_REASSIGNED' : 'MENTOR_ASSIGNED',
    entityType: 'Internship',
    entityId: internship._id,
    oldValue: { mentorId: previousMentorId },
    newValue: { mentorId: String(mentor._id), mentorName: mentor.name },
  });

  // In-app notifications
  await createNotification({
    recipientId: mentor._id,
    title: 'New Intern Assigned',
    message: `${internship.candidateId?.fullName || 'An intern'} has been assigned to you.`,
    type: 'internship',
    link: '/intern-management/mentor/interns',
    relatedEntity: { entityType: 'Internship', entityId: internship._id },
  });

  if (internship.internUserId) {
    await createNotification({
      recipientId: internship.internUserId,
      title: 'Mentor Assigned',
      message: `${mentor.name} has been assigned as your mentor.`,
      type: 'internship',
      link: '/intern-management/intern/mentor',
      relatedEntity: { entityType: 'Internship', entityId: internship._id },
    });
  }

  // Send Mentor Assignment Email gracefully
  if (mentor.email) {
    const emailPayload = buildMentorAssignmentEmail({
      mentorName: mentor.name,
      internName: internship.candidateId?.fullName || 'Intern',
      internEmail: internship.candidateId?.email || '',
      departmentName: internship.departmentId?.name || '—',
      designation: internship.positionId?.title || 'Intern',
      startDate: internship.startDate,
      endDate: internship.endDate,
      duration: internship.duration,
      workMode: internship.workMode,
      dashboardUrl: `${getClientBaseUrl()}/mentor`,
    });
    sendEmail({
      to: mentor.email,
      ...emailPayload,
      eventType: 'MENTOR_ASSIGNED',
      relatedEntity: { entityType: 'Internship', entityId: internship._id },
    }).catch(() => {});
  }

  const updated = await Internship.findById(internship._id)
    .populate('candidateId', 'fullName email phone candidateCode')
    .populate('mentorId', 'name email designation avatarUrl')
    .populate('departmentId', 'name code')
    .populate('positionId', 'title')
    .lean();

  return sendSuccess(res, { message: `Assigned ${mentor.name} as mentor`, data: updated });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. TASKS, PROGRESS UPDATES, COMMENTS, SUBMISSIONS & REVIEWS
// ─────────────────────────────────────────────────────────────────────────────

export const listTasks = asyncHandler(async (req, res) => {
  const filter = await buildTaskScopeFilter(req.user, req.query, req);
  const tasks = await InternTask.find(filter)
    .populate({
      path: 'internshipId',
      select: 'internshipCode candidateId departmentId positionId',
      populate: [
        { path: 'candidateId', select: 'fullName email' },
        { path: 'departmentId', select: 'name' },
      ],
    })
    .populate('internId', 'name email avatarUrl')
    .populate('mentorId', 'name email designation')
    .populate('departmentId', 'name')
    .sort({ createdAt: -1 })
    .lean();

  return sendSuccess(res, { data: tasks.map(enrichTask) });
});

export const getTaskDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new AppError('Invalid task ID', 400);

  const task = await InternTask.findById(id)
    .populate({
      path: 'internshipId',
      populate: [
        { path: 'candidateId', select: 'fullName email' },
        { path: 'departmentId', select: 'name' },
        { path: 'positionId', select: 'title' },
      ],
    })
    .populate('internId', 'name email avatarUrl')
    .populate('mentorId', 'name email designation avatarUrl')
    .populate('departmentId', 'name')
    .lean();

  if (!task) throw new AppError('Task not found', 404);
  assertInternshipAccess(req.user, task.internshipId, req);

  const [progressUpdates, submissions] = await Promise.all([
    TaskProgressUpdate.find({ taskId: task._id }).sort({ createdAt: -1 }).lean(),
    TaskSubmission.find({ taskId: task._id }).populate('reviewedBy', 'name').sort({ version: -1 }).lean(),
  ]);

  return sendSuccess(res, {
    data: {
      task: enrichTask(task),
      progressUpdates,
      submissions,
    },
  });
});

export const createTask = asyncHandler(async (req, res) => {
  const body = req.body;
  const targets = body.internshipIds?.length
    ? body.internshipIds
    : body.internshipId
    ? [body.internshipId]
    : [];

  if (!targets.length) throw new AppError('Select at least one intern to assign this task', 400);

  // Pre-validate ALL target internships & permissions before creating any task to prevent partial bulk assignments
  const validInternships = [];
  for (const internshipId of targets) {
    if (!mongoose.Types.ObjectId.isValid(internshipId)) {
      throw new AppError(`Invalid internship ID: ${internshipId}`, 400);
    }
    const internship = await Internship.findById(internshipId)
      .populate('candidateId', 'fullName email')
      .lean();
    assertInternshipAccess(req.user, internship, req);
    validInternships.push(internship);
  }

  const attachments = await uploadFilesFromReq(req);
  const created = [];

  for (const internship of validInternships) {

    const taskCode = await getNextCode('TSK', 'intern_task_code');
    const task = await InternTask.create({
      taskCode,
      title: body.title,
      description: body.description,
      instructions: body.instructions || '',
      expectedDeliverables: body.expectedDeliverables || '',
      category: body.category || 'Development',
      priority: body.priority || 'Medium',
      status: 'Assigned',
      internshipId: internship._id,
      internId: internship.internUserId || null,
      mentorId: internship.mentorId || req.user._id,
      departmentId: internship.departmentId,
      createdBy: req.user._id,
      startDate: new Date(body.startDate),
      dueDate: new Date(body.dueDate),
      estimatedHours: body.estimatedHours || 4,
      recurrence: body.recurrence || 'None',
      referenceLinks: body.referenceLinks || [],
      attachments,
      history: [
        {
          action: 'TASK_ASSIGNED',
          actorId: req.user._id,
          actorName: req.user.name,
          details: `Assigned to ${internship.candidateId?.fullName || 'Intern'}`,
        },
      ],
    });
    created.push(task);

    if (internship.internUserId) {
      await createNotification({
        recipientId: internship.internUserId,
        title: `New Task Assigned: ${task.taskCode}`,
        message: `${task.title} (Due ${getLocalYMD(task.dueDate)})`,
        type: 'task',
        link: `/intern-management/intern/tasks/${task._id}`,
        relatedEntity: { entityType: 'InternTask', entityId: task._id },
      });
    }

    const internEmail = internship.candidateId?.email;
    if (internEmail) {
      const emailPayload = buildInternTaskEventEmail({
        internName: internship.candidateId?.fullName || 'Intern',
        eventTitle: 'New Task Assigned',
        introText: `${req.user.name} has assigned you a new task.`,
        taskCode: task.taskCode,
        taskTitle: task.title,
        taskDescription: task.description,
        priority: task.priority,
        assignedAt: task.createdAt,
        dueDate: task.dueDate,
        mentorName: req.user.name,
        dashboardUrl: `${getClientBaseUrl()}/intern-management/intern/tasks/${task._id}`,
      });
      sendEmail({
        to: internEmail,
        ...emailPayload,
        eventType: 'TASK_ASSIGNED',
        entityType: 'InternTask',
        entityId: task._id,
        dedupeKey: `task_assigned:${task._id}`,
      }).catch(() => {});
    }

    await recordActivity({
      actor: req.user,
      action: 'TASK_ASSIGNED',
      entityType: 'InternTask',
      entityId: task._id,
      newValue: { taskCode: task.taskCode, title: task.title },
      metadata: { internshipId: String(internship._id) },
    });
  }

  return sendSuccess(res, {
    statusCode: 201,
    message: `Assigned ${created.length} task${created.length > 1 ? 's' : ''}`,
    data: created,
  });
});

export const updateTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const task = await InternTask.findById(id).populate({
    path: 'internshipId',
    populate: { path: 'candidateId', select: 'fullName email' },
  });
  if (!task) throw new AppError('Task not found', 404);
  assertInternshipAccess(req.user, task.internshipId, req);

  const oldDue = task.dueDate ? getLocalYMD(task.dueDate) : '';
  const fields = [
    'title',
    'description',
    'instructions',
    'expectedDeliverables',
    'category',
    'priority',
    'status',
    'estimatedHours',
    'referenceLinks',
  ];
  for (const f of fields) {
    if (req.body[f] !== undefined) task[f] = req.body[f];
  }
  if (req.body.startDate) task.startDate = new Date(req.body.startDate);
  if (req.body.dueDate) task.dueDate = new Date(req.body.dueDate);
  if (req.body.status === 'Completed' && !task.completedAt) task.completedAt = new Date();

  task.history.push({
    action: 'TASK_UPDATED',
    actorId: req.user._id,
    actorName: req.user.name,
    details: 'Task details or schedule updated',
  });
  await task.save();

  const newDue = task.dueDate ? getLocalYMD(task.dueDate) : '';
  if (oldDue !== newDue) {
    task.history.push({
      action: 'DEADLINE_UPDATED',
      actorId: req.user._id,
      actorName: req.user.name,
      details: `Deadline updated from ${oldDue || '—'} to ${newDue}`,
    });
    await task.save();
  }
  if (oldDue !== newDue && task.internId) {
    await createNotification({
      recipientId: task.internId,
      title: `Task Deadline Updated: ${task.taskCode}`,
      message: `${task.title} new due date is ${newDue}`,
      type: 'task',
      link: `/intern-management/intern/tasks/${task._id}`,
      relatedEntity: { entityType: 'InternTask', entityId: task._id },
    });
    const internEmail = task.internshipId?.candidateId?.email;
    if (internEmail) {
      const emailPayload = buildInternTaskEventEmail({
        internName: task.internshipId?.candidateId?.fullName || 'Intern',
        eventTitle: 'Task Deadline Changed',
        introText: `The deadline for "${task.title}" has been updated to ${newDue}.`,
        taskCode: task.taskCode,
        taskTitle: task.title,
        priority: task.priority,
        dueDate: task.dueDate,
        mentorName: req.user.name,
        dashboardUrl: `${getClientBaseUrl()}/intern-management/intern/tasks/${task._id}`,
      });
      sendEmail({ to: internEmail, ...emailPayload, eventType: 'TASK_UPDATED' }).catch(() => {});
    }
  }

  return sendSuccess(res, { message: 'Task updated', data: enrichTask(task.toObject()) });
});

export const internUpdateTaskStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const task = await InternTask.findById(id).populate('internshipId');
  if (!task) throw new AppError('Task not found', 404);
  assertInternshipAccess(req.user, task.internshipId, req);

  if (!['Assigned', 'Accepted'].includes(task.status)) {
    throw new AppError(`Task is already ${task.status}`, 400);
  }

  task.status = 'In Progress';
  task.history.push({
    action: 'STARTED_WORKING',
    actorId: req.user._id,
    actorName: req.user.name,
    details: 'Intern started working on the task',
  });
  await task.save();
  return sendSuccess(res, { message: 'Task started — now In Progress', data: enrichTask(task.toObject()) });
});

export const addTaskComment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const task = await InternTask.findById(id).populate('internshipId').populate('mentorId', 'name email');
  if (!task) throw new AppError('Task not found', 404);
  assertInternshipAccess(req.user, task.internshipId, req);

  if (['Approved', 'Completed'].includes(task.status)) {
    throw new AppError('Approved or completed tasks cannot be resubmitted.', 400);
  }

  task.comments.push({
    authorId: req.user._id,
    authorName: req.user.name,
    authorRole: getEffectivePortalRole(req.user, req),
    message: req.body.message,
    isBlocker: Boolean(req.body.isBlocker),
  });
  await task.save();

  if (getEffectivePortalRole(req.user, req) === 'intern' && task.mentorId?._id) {
    await createNotification({
      recipientId: task.mentorId._id,
      title: req.body.isBlocker ? `Blocker Reported: ${task.taskCode}` : `New Comment: ${task.taskCode}`,
      message: `${req.user.name}: ${req.body.message.slice(0, 100)}`,
      type: 'task',
      link: `/intern-management/mentor/tasks/${task._id}`,
      relatedEntity: { entityType: 'InternTask', entityId: task._id },
    });
    if (req.body.isBlocker && task.mentorId.email) {
      const emailPayload = buildMentorTaskEventEmail({
        mentorName: task.mentorId.name,
        internName: req.user.name,
        eventTitle: 'Blocker / Assistance Requested',
        introText: `${req.user.name} reported a blocker on task "${task.title}".`,
        itemLabel: 'Blocker Message',
        itemValue: req.body.message,
        dashboardUrl: `${getClientBaseUrl()}/intern-management/mentor/tasks/${task._id}`,
      });
      sendEmail({ to: task.mentorId.email, ...emailPayload, eventType: 'TASK_BLOCKER' }).catch(() => {});
    }
  } else if (getEffectivePortalRole(req.user, req) !== 'intern' && task.internId) {
    await createNotification({
      recipientId: task.internId,
      title: `Mentor Comment: ${task.taskCode}`,
      message: `${req.user.name}: ${req.body.message.slice(0, 100)}`,
      type: 'task',
      link: `/intern-management/intern/tasks/${task._id}`,
      relatedEntity: { entityType: 'InternTask', entityId: task._id },
    });
  }

  return sendSuccess(res, { message: 'Comment added', data: enrichTask(task.toObject()) });
});

export const addTaskProgressUpdate = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const task = await InternTask.findById(id).populate('internshipId');
  if (!task) throw new AppError('Task not found', 404);
  assertInternshipAccess(req.user, task.internshipId, req);

  const attachments = await uploadFilesFromReq(req);
  const update = await TaskProgressUpdate.create({
    taskId: task._id,
    internshipId: task.internshipId._id,
    internId: req.user._id,
    workCompleted: req.body.workCompleted,
    progressPercent: req.body.progressPercent,
    timeSpentHours: req.body.timeSpentHours,
    challengesFaced: req.body.challengesFaced || '',
    nextSteps: req.body.nextSteps || '',
    hasBlocker: Boolean(req.body.hasBlocker),
    attachments,
  });

  task.progressPercent = req.body.progressPercent;
  if (task.status === 'Assigned' || task.status === 'Accepted') {
    task.status = 'In Progress';
  }
  task.history.push({
    action: 'PROGRESS_UPDATED',
    actorId: req.user._id,
    actorName: req.user.name,
    details: `Progress updated to ${req.body.progressPercent}% (${req.body.timeSpentHours}h)`,
  });
  await task.save();

  if (req.body.hasBlocker && task.mentorId) {
    await createNotification({
      recipientId: task.mentorId,
      title: `Progress Blocker: ${task.taskCode}`,
      message: `${req.user.name} flagged a challenge in ${task.title}`,
      type: 'task',
      link: `/intern-management/mentor/tasks/${task._id}`,
    });
  }

  return sendSuccess(res, { statusCode: 201, message: 'Daily progress recorded', data: update });
});

export const listSubmissions = asyncHandler(async (req, res) => {
  const filter = {};
  const role = getEffectivePortalRole(req.user, req);
  if (role === 'mentor') {
    const myInternships = await Internship.find({ mentorId: req.user._id }).select('_id').lean();
    filter.internshipId = { $in: myInternships.map((i) => i._id) };
  } else if (role === 'intern') {
    const myInternship = await resolveInternInternship(req.user);
    if (!myInternship) return sendSuccess(res, { data: [] });
    filter.internshipId = myInternship._id;
  }
  if (req.query.reviewStatus) filter.reviewStatus = req.query.reviewStatus;

  const submissions = await TaskSubmission.find(filter)
    .populate('taskId', 'taskCode title priority dueDate status')
    .populate('internId', 'name email avatarUrl')
    .populate('reviewedBy', 'name')
    .sort({ createdAt: -1 })
    .lean();

  return sendSuccess(res, { data: submissions });
});

export const submitTaskWork = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const task = await InternTask.findById(id).populate('internshipId').populate('mentorId', 'name email');
  if (!task) throw new AppError('Task not found', 404);
  assertInternshipAccess(req.user, task.internshipId, req);

  if (['Approved', 'Completed'].includes(task.status)) {
    throw new AppError('Approved or completed tasks cannot be resubmitted.', 400);
  }

  const lastSub = await TaskSubmission.findOne({ taskId: task._id }).sort({ version: -1 }).lean();
  const nextVersion = (lastSub?.version || 0) + 1;
  const attachments = await uploadFilesFromReq(req);

  const submission = await TaskSubmission.create({
    taskId: task._id,
    internshipId: task.internshipId._id,
    internId: req.user._id,
    version: nextVersion,
    completionDescription: req.body.completionDescription,
    workSummary: req.body.workSummary || '',
    githubUrl: req.body.githubUrl || '',
    liveUrl: req.body.liveUrl || '',
    comments: req.body.comments || '',
    attachments,
    reviewStatus: 'Pending Review',
  });

  task.status = nextVersion > 1 ? 'Resubmitted' : 'Submitted for Review';
  task.progressPercent = 100;
  task.history.push({
    action: nextVersion > 1 ? 'RESUBMITTED' : 'SUBMITTED',
    actorId: req.user._id,
    actorName: req.user.name,
    details: `Submitted work (v${nextVersion})`,
  });
  await task.save();

  if (task.mentorId?._id) {
    await createNotification({
      recipientId: task.mentorId._id,
      title: `Submission Ready: ${task.taskCode}`,
      message: `${req.user.name} submitted v${nextVersion} of "${task.title}"`,
      type: 'task',
      link: `/intern-management/mentor/tasks/${task._id}`,
      relatedEntity: { entityType: 'TaskSubmission', entityId: submission._id },
    });
    if (task.mentorId.email) {
      const emailPayload = buildMentorTaskEventEmail({
        mentorName: task.mentorId.name,
        internName: req.user.name,
        eventTitle: 'Task Submitted for Review',
        introText: `${req.user.name} submitted v${nextVersion} of "${task.title}" for your review.`,
        itemLabel: 'Task',
        itemValue: `${task.taskCode} · ${task.title}`,
        dashboardUrl: `${getClientBaseUrl()}/intern-management/mentor/tasks/${task._id}`,
      });
      sendEmail({ to: task.mentorId.email, ...emailPayload, eventType: 'TASK_SUBMITTED' }).catch(() => {});
    }
  }

  return sendSuccess(res, { statusCode: 201, message: `Work submitted (v${nextVersion})`, data: submission });
});

export const reviewTaskSubmission = asyncHandler(async (req, res) => {
  const { submissionId } = req.params;
  const submission = await TaskSubmission.findById(submissionId).populate('internId', 'name email');
  if (!submission) throw new AppError('Submission not found', 404);

  const task = await InternTask.findById(submission.taskId).populate('internshipId');
  if (!task) throw new AppError('Parent task not found', 404);
  assertInternshipAccess(req.user, task.internshipId, req);

  const { decision, markCompleted, mentorFeedback, improvementSuggestions } = req.body;
  submission.reviewStatus = decision;
  submission.reviewedBy = req.user._id;
  submission.reviewedAt = new Date();
  submission.mentorFeedback = mentorFeedback;
  submission.improvementSuggestions = improvementSuggestions || '';
  await submission.save();

  if (decision === 'Approved') {
    task.status = markCompleted ? 'Completed' : 'Approved';
    if (markCompleted) {
      task.completedAt = task.completedAt || new Date();
    }
  } else {
    task.status = 'Revision Requested';
    task.completedAt = null;
  }
  task.history.push({
    action: decision === 'Approved' ? 'SUBMISSION_APPROVED' : 'REVISION_REQUESTED',
    actorId: req.user._id,
    actorName: req.user.name,
    details: mentorFeedback,
  });
  await task.save();

  if (submission.internId?._id) {
    await createNotification({
      recipientId: submission.internId._id,
      title: decision === 'Approved' ? `Task Approved: ${task.taskCode}` : `Revision Requested: ${task.taskCode}`,
      message: `${req.user.name}: ${mentorFeedback.slice(0, 100)}`,
      type: 'task',
      link: `/intern-management/intern/tasks/${task._id}`,
      relatedEntity: { entityType: 'TaskSubmission', entityId: submission._id },
    });
    if (submission.internId.email) {
      const emailPayload = buildInternTaskEventEmail({
        internName: submission.internId.name,
        eventTitle: decision === 'Approved' ? 'Task Approved' : 'Revision Requested',
        introText:
          decision === 'Approved'
            ? `Your submission for "${task.title}" has been approved by ${req.user.name}.`
            : `${req.user.name} requested revisions on "${task.title}".`,
        taskCode: task.taskCode,
        taskTitle: task.title,
        mentorName: req.user.name,
        feedback: mentorFeedback,
        dashboardUrl: `${getClientBaseUrl()}/intern-tasks/${task._id}`,
      });
      sendEmail({ to: submission.internId.email, ...emailPayload, eventType: 'TASK_REVIEWED' }).catch(() => {});
    }
  }

  await recordActivity({
    actor: req.user,
    action: decision === 'Approved' ? 'SUBMISSION_APPROVED' : 'REVISION_REQUESTED',
    entityType: 'InternTask',
    entityId: task._id,
    newValue: { status: task.status },
    metadata: { internshipId: String(task.internshipId._id) },
  });

  return sendSuccess(res, { message: `Submission ${decision.toLowerCase()}`, data: submission });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. DAILY WORK LOGS / INTERNSHIP JOURNAL
// ─────────────────────────────────────────────────────────────────────────────

export const listDailyLogs = asyncHandler(async (req, res) => {
  const filter = {};
  const role = getEffectivePortalRole(req.user, req);
  if (role === 'mentor') {
    const myInternships = await Internship.find({ mentorId: req.user._id }).select('_id').lean();
    filter.internshipId = { $in: myInternships.map((i) => i._id) };
    filter.status = { $ne: 'Draft' };
  } else if (role === 'intern') {
    const myInternship = await resolveInternInternship(req.user);
    if (!myInternship) return sendSuccess(res, { data: [] });
    filter.internshipId = myInternship._id;
  } else if (req.query.internshipId && mongoose.Types.ObjectId.isValid(req.query.internshipId)) {
    filter.internshipId = req.query.internshipId;
  }

  if (req.query.status) {
    if (role === 'mentor' && req.query.status === 'Draft') {
      // Mentors can never read interns' private Draft work logs via query string override
      return sendSuccess(res, { data: [] });
    }
    filter.status = req.query.status;
  }
  if (req.query.dateFrom || req.query.dateTo) {
    filter.reportDate = {};
    if (req.query.dateFrom) filter.reportDate.$gte = req.query.dateFrom;
    if (req.query.dateTo) filter.reportDate.$lte = req.query.dateTo;
  }
  if (req.query.search) {
    filter.$or = [
      { workSummary: { $regex: req.query.search, $options: 'i' } },
      { importantTopics: { $regex: req.query.search, $options: 'i' } },
      { reportDate: { $regex: req.query.search, $options: 'i' } },
    ];
  }

  const logs = await DailyWorkLog.find(filter)
    .populate('internId', 'name email avatarUrl')
    .populate('mentorId', 'name')
    .populate('reviewedBy', 'name')
    .populate('tasksWorkedOn', 'taskCode title')
    .sort({ reportDate: -1, createdAt: -1 })
    .lean();

  return sendSuccess(res, { data: logs });
});

export const createDailyLog = asyncHandler(async (req, res) => {
  const internship = await resolveInternInternship(req.user);
  if (!internship) throw new AppError('No active internship profile linked to your account', 404);

  const settings = await Setting.findOne({ key: 'global' }).lean();
  if (!settings?.allowMultipleDailyLogsPerDay) {
    const existing = await DailyWorkLog.findOne({
      internshipId: internship._id,
      reportDate: req.body.reportDate,
    }).lean();
    if (existing) {
      throw new AppError(`A daily work log already exists for ${req.body.reportDate}. Edit that entry instead.`, 409);
    }
  }

  const attachments = await uploadFilesFromReq(req);
  const log = await DailyWorkLog.create({
    internshipId: internship._id,
    internId: req.user._id,
    mentorId: internship.mentorId?._id || internship.mentorId || null,
    ...req.body,
    attachments,
    submittedAt: req.body.status === 'Submitted' ? new Date() : null,
  });

  if (log.status === 'Submitted' && log.mentorId) {
    await createNotification({
      recipientId: log.mentorId,
      title: `Daily Work Blog Submitted`,
      message: `${req.user.name} submitted their work log for ${log.reportDate}`,
      type: 'daily_log',
      link: '/intern-management/mentor/reports',
      relatedEntity: { entityType: 'DailyWorkLog', entityId: log._id },
    });
    if (internship.mentorId?.email) {
      const emailPayload = buildMentorTaskEventEmail({
        mentorName: internship.mentorId.name,
        internName: req.user.name,
        eventTitle: 'Daily Work Log Submitted',
        introText: `${req.user.name} submitted their daily work log for ${log.reportDate}.`,
        itemLabel: 'Summary',
        itemValue: log.workSummary.slice(0, 180),
        dashboardUrl: `${getClientBaseUrl()}/intern-management/mentor/reports`,
      });
      sendEmail({ to: internship.mentorId.email, ...emailPayload, eventType: 'DAILY_LOG_SUBMITTED' }).catch(() => {});
    }
  }

  return sendSuccess(res, { statusCode: 201, message: 'Daily work log saved', data: log });
});

export const updateDailyLog = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const log = await DailyWorkLog.findById(id);
  if (!log) throw new AppError('Daily work log not found', 404);
  if (String(log.internId) !== String(req.user._id)) {
    throw new AppError('You can only edit your own daily work logs', 403);
  }
  if (!['Draft', 'Needs Improvement'].includes(log.status)) {
    throw new AppError('Submitted or reviewed work logs cannot be edited', 400);
  }

  const attachments = await uploadFilesFromReq(req);
  // Strict allowlist prevents mass-assignment of protected ownership/review fields (mentorId, internId, reviewedBy, etc.)
  const allowedFields = [
    'reportDate',
    'workSummary',
    'importantTopics',
    'technologiesUsed',
    'tasksWorkedOn',
    'learningNotes',
    'challenges',
    'nextDayPlan',
    'timeSpentHours',
  ];
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      log[field] = req.body[field];
    }
  }
  if (req.body.status === 'Draft' || req.body.status === 'Submitted') {
    log.status = req.body.status;
  }
  if (attachments.length) log.attachments.push(...attachments);
  if (log.status === 'Submitted' && !log.submittedAt) log.submittedAt = new Date();
  await log.save();

  return sendSuccess(res, { message: 'Daily work log updated', data: log });
});

export const reviewDailyLog = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const log = await DailyWorkLog.findById(id);
  if (!log) throw new AppError('Daily work log not found', 404);

  const internship = await Internship.findById(log.internshipId).lean();
  assertInternshipAccess(req.user, internship, req);

  log.status = req.body.status || 'Reviewed';
  log.mentorComment = req.body.mentorComment;
  log.reviewedBy = req.user._id;
  log.reviewedAt = new Date();
  await log.save();

  await createNotification({
    recipientId: log.internId,
    title: `Daily Log ${log.status}`,
    message: `${req.user.name} commented on your ${log.reportDate} log`,
    type: 'daily_log',
    link: '/intern-management/intern/reports',
    relatedEntity: { entityType: 'DailyWorkLog', entityId: log._id },
  });

  return sendSuccess(res, { message: 'Daily work log reviewed', data: log });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. EVALUATIONS, CSV EXPORTS & PRIVATE ATTACHMENTS
// ─────────────────────────────────────────────────────────────────────────────

export const listEvaluations = asyncHandler(async (req, res) => {
  const filter = {};
  const role = getEffectivePortalRole(req.user, req);
  if (role === 'mentor') {
    const myInternships = await Internship.find({ mentorId: req.user._id }).select('_id').lean();
    filter.internshipId = { $in: myInternships.map((i) => i._id) };
  } else if (role === 'intern') {
    const myInternship = await resolveInternInternship(req.user);
    if (!myInternship) return sendSuccess(res, { data: [] });
    filter.internshipId = myInternship._id;
  } else if (req.query.internshipId && mongoose.Types.ObjectId.isValid(req.query.internshipId)) {
    filter.internshipId = req.query.internshipId;
  }

  const evaluations = await InternEvaluation.find(filter)
    .populate({
      path: 'internshipId',
      select: 'internshipCode candidateId departmentId',
      populate: [
        { path: 'candidateId', select: 'fullName email' },
        { path: 'departmentId', select: 'name' },
      ],
    })
    .populate('mentorId', 'name designation')
    .sort({ createdAt: -1 })
    .lean();

  return sendSuccess(res, { data: evaluations });
});

export const createEvaluation = asyncHandler(async (req, res) => {
  const internship = await Internship.findById(req.body.internshipId).lean();
  assertInternshipAccess(req.user, internship, req);

  const evaluation = await InternEvaluation.create({
    ...req.body,
    mentorId: req.user._id,
  });

  if (internship.internUserId) {
    await createNotification({
      recipientId: internship.internUserId,
      title: `New Performance Evaluation: ${req.body.periodLabel}`,
      message: `${req.user.name} rated your performance ${req.body.overallScore}/5`,
      type: 'internship',
      link: '/intern-management/intern/feedback',
      relatedEntity: { entityType: 'InternEvaluation', entityId: evaluation._id },
    });
  }

  return sendSuccess(res, { statusCode: 201, message: 'Evaluation saved', data: evaluation });
});

const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export const exportInternshipReportCsv = asyncHandler(async (req, res) => {
  const { reportType = 'interns', dateFrom, dateTo } = req.query;
  let headers = [];
  let rows = [];

  if (reportType === 'tasks') {
    const filter = {};
    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) filter.createdAt.$gte = new Date(dateFrom);
      if (dateTo) filter.createdAt.$lte = new Date(dateTo);
    }
    const tasks = await InternTask.find(filter)
      .populate('internId', 'name')
      .populate('mentorId', 'name')
      .populate('departmentId', 'name')
      .sort({ createdAt: -1 })
      .lean();
    headers = ['Task Code', 'Title', 'Intern', 'Mentor', 'Department', 'Priority', 'Status', 'Progress %', 'Due Date'];
    rows = tasks.map((t) => [
      t.taskCode,
      t.title,
      t.internId?.name || '—',
      t.mentorId?.name || '—',
      t.departmentId?.name || '—',
      t.priority,
      t.status,
      t.progressPercent,
      getLocalYMD(t.dueDate),
    ]);
  } else if (reportType === 'daily_logs') {
    const filter = {};
    if (dateFrom || dateTo) {
      filter.reportDate = {};
      if (dateFrom) filter.reportDate.$gte = dateFrom;
      if (dateTo) filter.reportDate.$lte = dateTo;
    }
    const logs = await DailyWorkLog.find(filter)
      .populate('internId', 'name')
      .populate('mentorId', 'name')
      .sort({ reportDate: -1 })
      .lean();
    headers = ['Report Date', 'Intern', 'Mentor', 'Hours', 'Status', 'Work Summary'];
    rows = logs.map((l) => [
      l.reportDate,
      l.internId?.name || '—',
      l.mentorId?.name || '—',
      l.timeSpentHours,
      l.status,
      l.workSummary,
    ]);
  } else {
    const [internships, tasks, logs] = await Promise.all([
      Internship.find()
        .populate('candidateId', 'fullName email')
        .populate('mentorId', 'name')
        .populate('departmentId', 'name')
        .populate('positionId', 'title')
        .sort({ createdAt: -1 })
        .lean(),
      InternTask.find().lean(),
      DailyWorkLog.find().lean(),
    ]);
    headers = ['Code', 'Intern Name', 'Email', 'Department', 'Position', 'Mentor', 'Status', 'Total Tasks', 'Completed', 'Completion %', 'Daily Logs'];
    rows = internships.map((i) => {
      const iTasks = tasks.filter((t) => String(t.internshipId) === String(i._id));
      const done = iTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length;
      const rate = iTasks.length ? Math.round((done / iTasks.length) * 100) : 0;
      const iLogs = logs.filter((l) => String(l.internshipId) === String(i._id) && l.status !== 'Draft').length;
      return [
        i.internshipCode,
        i.candidateId?.fullName || '—',
        i.candidateId?.email || '—',
        i.departmentId?.name || '—',
        i.positionId?.title || '—',
        i.mentorId?.name || 'Unassigned',
        i.status,
        iTasks.length,
        done,
        `${rate}%`,
        iLogs,
      ];
    });
  }

  const csv = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="hireflow-${reportType}-report.csv"`);
  return res.send(csv);
});

export const serveAttachmentFile = asyncHandler(async (req, res) => {
  const filePath = getLocalAttachmentPath(req.params.fileName);
  if (!fs.existsSync(filePath)) throw new AppError('Attachment not found', 404);
  return res.sendFile(filePath);
});

export const serveAttachmentProxy = asyncHandler(async (req, res) => {
  const { publicId = '', url = '', name = 'attachment', mimeType = '' } = req.query;
  const safeName = path.basename(String(name || 'attachment')).replace(/["\r\n]/g, '_');

  // Local attachment URL fallback
  if (typeof url === 'string' && url.startsWith('/api/intern-portal/attachments/')) {
    const fileName = url.split('/').pop();
    const filePath = getLocalAttachmentPath(fileName);
    if (!fs.existsSync(filePath)) throw new AppError('Attachment not found', 404);
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    return res.sendFile(filePath);
  }

  if (!publicId && !url) {
    throw new AppError('Attachment identifier is required', 400);
  }

  // SSRF protection: only allow trusted Cloudinary hosts or our own local attachment endpoint
  const rawUrl = String(url || '').trim();
  if (rawUrl) {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new AppError('Invalid attachment URL', 400);
    }
    const isHttps = parsed.protocol === 'https:';
    const host = parsed.hostname.toLowerCase();
    const isTrustedHost = host === 'res.cloudinary.com' || host.endsWith('.cloudinary.com');
    if (!isHttps || !isTrustedHost) {
      throw new AppError('Untrusted attachment URL host is blocked for security reasons.', 403);
    }
  }

  const buffer = await fetchCloudinaryResumeBuffer(String(publicId), rawUrl);
  if (!buffer) {
    throw new AppError('Unable to retrieve attachment file', 404);
  }

  const ext = path.extname(safeName).toLowerCase();
  const inferredMime =
    mimeType ||
    (ext === '.pdf'
      ? 'application/pdf'
      : ext === '.png'
      ? 'image/png'
      : ext === '.jpg' || ext === '.jpeg'
      ? 'image/jpeg'
      : ext === '.webp'
      ? 'image/webp'
      : ext === '.gif'
      ? 'image/gif'
      : ext === '.txt'
      ? 'text/plain'
      : ext === '.csv'
      ? 'text/csv'
      : ext === '.zip'
      ? 'application/zip'
      : ext === '.pptx'
      ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      : ext === '.ppt'
      ? 'application/vnd.ms-powerpoint'
      : ext === '.docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : ext === '.doc'
      ? 'application/msword'
      : ext === '.xlsx'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : ext === '.xls'
      ? 'application/vnd.ms-excel'
      : 'application/octet-stream');

  res.setHeader('Content-Type', inferredMime);
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  return res.send(buffer);
});

export const getPortalFormOptions = asyncHandler(async (req, res) => {
  const [candidates, departments, positions] = await Promise.all([
    Candidate.find().select('fullName email candidateCode').sort({ createdAt: -1 }).limit(200).lean(),
    Department.find({ isActive: true }).select('name code').sort({ name: 1 }).lean(),
    InternshipPosition.find({ isActive: true }).select('title departmentId').sort({ title: 1 }).lean(),
  ]);
  return sendSuccess(res, { data: { candidates, departments, positions } });
});

export const getPortalActivity = asyncHandler(async (req, res) => {
  const logs = await ActivityLog.find({
    entityType: { $in: ['Internship', 'InternTask', 'DailyWorkLog', 'TaskSubmission'] },
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return sendSuccess(res, { data: logs });
});
