import fs from 'fs';
import mongoose from 'mongoose';
import { Internship } from '../models/Internship.js';
import { Candidate } from '../models/Candidate.js';
import { User } from '../models/User.js';
import { InternTask } from '../models/InternTask.js';
import { TaskProgressUpdate } from '../models/TaskProgressUpdate.js';
import { TaskSubmission } from '../models/TaskSubmission.js';
import { DailyWorkLog } from '../models/DailyWorkLog.js';
import { InternAttendance } from '../models/InternAttendance.js';
import { InternEvaluation } from '../models/InternEvaluation.js';
import { getNextCode } from '../models/Counter.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';
import { createNotification, notifyRoles } from '../services/notificationService.js';
import { uploadAttachmentFile, getLocalAttachmentPath } from '../services/storageService.js';

const pad2 = (n) => String(n).padStart(2, '0');
const getLocalYMD = (d = new Date()) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const isTaskOverdue = (task) => {
  if (!task || !task.dueDate) return false;
  if (['Approved', 'Completed'].includes(task.status)) return false;
  return new Date(task.dueDate) < new Date();
};

const enrichTask = (t) => ({
  ...t,
  isOverdue: isTaskOverdue(t),
});

const uploadMultipleFiles = async (files = []) => {
  if (!files || files.length === 0) return [];
  return Promise.all(files.map((f) => uploadAttachmentFile(f)));
};

const resolveInternInternship = async (user) => {
  let internship = await Internship.findOne({ internUserId: user._id })
    .populate('candidateId', 'fullName email phone candidateCode')
    .populate('departmentId', 'name code')
    .populate('positionId', 'title')
    .populate('mentorId', 'name email designation avatarUrl')
    .sort({ createdAt: -1 })
    .lean();

  if (!internship && user?.email) {
    const candidate = await Candidate.findOne({ email: user.email.toLowerCase() }).select('_id').lean();
    if (candidate) {
      const matched = await Internship.findOne({ candidateId: candidate._id }).sort({ createdAt: -1 });
      if (matched && !matched.internUserId) {
        matched.internUserId = user._id;
        await matched.save();
        internship = await Internship.findById(matched._id)
          .populate('candidateId', 'fullName email phone candidateCode')
          .populate('departmentId', 'name code')
          .populate('positionId', 'title')
          .populate('mentorId', 'name email designation avatarUrl')
          .lean();
      }
    }
  }
  return internship;
};

const assertInternshipAccess = (user, internship) => {
  if (!internship) throw new AppError('Internship record not found', 404);
  if (user.role === 'admin' || user.role === 'recruiter') return;
  if (user.role === 'mentor' && String(internship.mentorId?._id || internship.mentorId) === String(user._id)) {
    return;
  }
  if (user.role === 'intern' && String(internship.internUserId?._id || internship.internUserId) === String(user._id)) {
    return;
  }
  throw new AppError('You do not have permission to access this internship record', 403);
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. DASHBOARDS (MENTOR, INTERN, ADMIN WORKSPACE & 360° INTERN PROFILE)
// ─────────────────────────────────────────────────────────────────────────────

export const getMentorDashboard = asyncHandler(async (req, res) => {
  const mentorFilter = req.user.role === 'admin' ? {} : { mentorId: req.user._id };

  const [internships, tasks, pendingSubmissions, pendingLogs] = await Promise.all([
    Internship.find({ ...mentorFilter, status: { $in: ['Active', 'Upcoming'] } })
      .populate('candidateId', 'fullName email candidateCode')
      .populate('internUserId', 'name email avatarUrl')
      .populate('departmentId', 'name code')
      .populate('positionId', 'title')
      .sort({ createdAt: -1 })
      .lean(),
    InternTask.find(mentorFilter)
      .populate('internId', 'name email avatarUrl')
      .populate('departmentId', 'name code')
      .sort({ dueDate: 1 })
      .lean(),
    TaskSubmission.find({ reviewStatus: 'Pending Review' })
      .populate({
        path: 'taskId',
        match: mentorFilter,
        select: 'taskCode title priority dueDate mentorId',
      })
      .populate('internId', 'name email avatarUrl')
      .sort({ createdAt: -1 })
      .lean(),
    DailyWorkLog.find({ ...mentorFilter, status: 'Submitted' })
      .populate('internId', 'name email avatarUrl')
      .populate('departmentId', 'name code')
      .sort({ reportDate: -1 })
      .limit(10)
      .lean(),
  ]);

  const myPendingSubmissions = pendingSubmissions.filter((s) => Boolean(s.taskId));
  const enrichedTasks = tasks.map(enrichTask);

  const kpis = {
    totalAssignedInterns: internships.length,
    totalAssignedTasks: enrichedTasks.length,
    pendingTasks: enrichedTasks.filter((t) => ['Assigned', 'Accepted'].includes(t.status)).length,
    inProgressTasks: enrichedTasks.filter((t) => t.status === 'In Progress').length,
    submittedTasks: enrichedTasks.filter((t) => ['Submitted for Review', 'Resubmitted'].includes(t.status)).length,
    completedTasks: enrichedTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length,
    overdueTasks: enrichedTasks.filter((t) => t.isOverdue).length,
    submissionsWaitingReview: myPendingSubmissions.length,
  };

  return sendSuccess(res, {
    data: {
      kpis,
      internships,
      recentTasks: enrichedTasks.slice(0, 10),
      pendingSubmissions: myPendingSubmissions.slice(0, 10),
      pendingDailyLogs: pendingLogs,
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
          completedTasks: 0,
          overdueTasks: 0,
          todaysTasks: 0,
          attendanceRate: 0,
        },
        upcomingDeadlines: [],
        latestFeedback: [],
        recentLogs: [],
      },
    });
  }

  const todayYMD = getLocalYMD();
  const [tasks, submissions, attendanceRecords, recentLogs] = await Promise.all([
    InternTask.find({ internId: req.user._id })
      .populate('mentorId', 'name email designation')
      .populate('departmentId', 'name code')
      .sort({ dueDate: 1 })
      .lean(),
    TaskSubmission.find({ internId: req.user._id, mentorFeedback: { $ne: '' } })
      .populate('taskId', 'taskCode title')
      .populate('reviewedBy', 'name')
      .sort({ reviewedAt: -1 })
      .limit(5)
      .lean(),
    InternAttendance.find({ internId: req.user._id }).sort({ date: -1 }).lean(),
    DailyWorkLog.find({ internId: req.user._id }).sort({ reportDate: -1 }).limit(5).lean(),
  ]);

  const enrichedTasks = tasks.map(enrichTask);
  const presentUnits = attendanceRecords.reduce((acc, r) => {
    if (r.status === 'Present') return acc + 1;
    if (r.status === 'Half Day') return acc + 0.5;
    return acc;
  }, 0);
  const workingDays = attendanceRecords.filter((r) => r.status !== 'Holiday').length;
  const attendanceRate = workingDays > 0 ? Math.round((presentUnits / workingDays) * 100) : 0;

  const todaysTasks = enrichedTasks.filter(
    (t) => getLocalYMD(new Date(t.dueDate)) === todayYMD && !['Approved', 'Completed'].includes(t.status)
  );

  const upcomingDeadlines = enrichedTasks
    .filter((t) => !['Approved', 'Completed'].includes(t.status))
    .slice(0, 6);

  return sendSuccess(res, {
    data: {
      internship,
      kpis: {
        totalAssignedTasks: enrichedTasks.length,
        pendingTasks: enrichedTasks.filter((t) => ['Assigned', 'Accepted', 'Revision Requested'].includes(t.status)).length,
        inProgressTasks: enrichedTasks.filter((t) => t.status === 'In Progress').length,
        completedTasks: enrichedTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length,
        overdueTasks: enrichedTasks.filter((t) => t.isOverdue).length,
        todaysTasks: todaysTasks.length,
        attendanceRate,
      },
      todaysTasks,
      upcomingDeadlines,
      latestFeedback: submissions,
      recentLogs,
      todayAttendance: attendanceRecords.find((a) => a.date === todayYMD) || null,
    },
  });
});

export const getAdminInternshipWorkspace = asyncHandler(async (req, res) => {
  const [internships, tasks, dailyLogs, submissions, attendance, mentors] = await Promise.all([
    Internship.find()
      .populate('candidateId', 'fullName email phone candidateCode')
      .populate('internUserId', 'name email avatarUrl')
      .populate('mentorId', 'name email designation avatarUrl')
      .populate('departmentId', 'name code')
      .populate('positionId', 'title')
      .sort({ createdAt: -1 })
      .lean(),
    InternTask.find().lean(),
    DailyWorkLog.find().sort({ reportDate: -1 }).lean(),
    TaskSubmission.find().sort({ createdAt: -1 }).lean(),
    InternAttendance.find().lean(),
    User.find({ role: { $in: ['mentor', 'admin'] }, isActive: true })
      .select('name email role designation avatarUrl')
      .sort({ name: 1 })
      .lean(),
  ]);

  const enrichedTasks = tasks.map(enrichTask);
  const completedTasksCount = enrichedTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length;
  const overdueTasksCount = enrichedTasks.filter((t) => t.isOverdue).length;
  const pendingTasksCount = enrichedTasks.filter((t) => !['Approved', 'Completed'].includes(t.status)).length;
  const submittedLogsCount = dailyLogs.filter((l) => l.status !== 'Draft').length;
  const awaitingReviewLogsCount = dailyLogs.filter((l) => l.status === 'Submitted').length;
  const avgCompletionRate =
    enrichedTasks.length > 0 ? Math.round((completedTasksCount / enrichedTasks.length) * 100) : 0;

  // Enrich each intern row with task & activity metrics
  const internRows = internships.map((intern) => {
    const internTasks = enrichedTasks.filter((t) => String(t.internshipId) === String(intern._id));
    const completed = internTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length;
    const pending = internTasks.length - completed;
    const overdue = internTasks.filter((t) => t.isOverdue).length;
    const internLogs = dailyLogs.filter((l) => String(l.internshipId) === String(intern._id));
    const internAtt = attendance.filter((a) => String(a.internshipId) === String(intern._id));
    const presentDays = internAtt.filter((a) => a.status === 'Present').length;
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
        presentDays,
        latestActivity: internLogs[0]?.updatedAt || internTasks[0]?.updatedAt || intern.updatedAt,
      },
    };
  });

  // Enrich mentors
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
    };
  });

  // Weekly task completion & daily reporting consistency (last 7 days)
  const dailyTrend = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const ymd = getLocalYMD(d);
    const label = d.toLocaleDateString('en-US', { weekday: 'short' });
    dailyTrend.push({
      date: ymd,
      day: label,
      reportsSubmitted: dailyLogs.filter((l) => l.reportDate === ymd && l.status !== 'Draft').length,
      tasksCompleted: enrichedTasks.filter(
        (t) => t.completedAt && getLocalYMD(new Date(t.completedAt)) === ymd
      ).length,
      presentInterns: attendance.filter((a) => a.date === ymd && a.status === 'Present').length,
    });
  }

  // Department-wise performance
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
        totalActiveInterns: internships.filter((i) => i.status === 'Active').length,
        completedInternships: internships.filter((i) => i.status === 'Completed').length,
        totalAssignedTasks: enrichedTasks.length,
        tasksCompleted: completedTasksCount,
        pendingTasks: pendingTasksCount,
        overdueTasks: overdueTasksCount,
        dailyReportsSubmitted: submittedLogsCount,
        reportsAwaitingReview: awaitingReviewLogsCount,
        avgTaskCompletionRate: avgCompletionRate,
        pendingSubmissions: submissions.filter((s) => s.reviewStatus === 'Pending Review').length,
      },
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
    .populate('candidateId', 'fullName email phone candidateCode education college skills')
    .populate('internUserId', 'name email avatarUrl lastLoginAt')
    .populate('mentorId', 'name email designation avatarUrl')
    .populate('departmentId', 'name code')
    .populate('positionId', 'title')
    .lean();

  assertInternshipAccess(req.user, internship);

  const [tasks, progressUpdates, submissions, dailyLogs, attendance, evaluations] = await Promise.all([
    InternTask.find({ internshipId }).populate('mentorId', 'name').sort({ dueDate: -1 }).lean(),
    TaskProgressUpdate.find({ internshipId }).populate('taskId', 'taskCode title').sort({ createdAt: -1 }).lean(),
    TaskSubmission.find({ internshipId })
      .populate('taskId', 'taskCode title')
      .populate('reviewedBy', 'name')
      .sort({ createdAt: -1 })
      .lean(),
    DailyWorkLog.find({ internshipId }).populate('reviewedBy', 'name').sort({ reportDate: -1 }).lean(),
    InternAttendance.find({ internshipId }).sort({ date: -1 }).lean(),
    InternEvaluation.find({ internshipId }).populate('mentorId', 'name designation').sort({ createdAt: -1 }).lean(),
  ]);

  const enrichedTasks = tasks.map(enrichTask);
  const completedTasks = enrichedTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length;
  const onTimeCount = enrichedTasks.filter(
    (t) => ['Approved', 'Completed'].includes(t.status) && t.completedAt && new Date(t.completedAt) <= new Date(t.dueDate)
  ).length;
  const approvedSubs = submissions.filter((s) => s.reviewStatus === 'Approved').length;
  const revisionSubs = submissions.filter((s) => s.reviewStatus === 'Revision Requested').length;
  const totalTimeLogged = dailyLogs.reduce((sum, l) => sum + (Number(l.timeSpentHours) || 0), 0);
  const presentUnits = attendance.reduce(
    (sum, a) => sum + (a.status === 'Present' ? 1 : a.status === 'Half Day' ? 0.5 : 0),
    0
  );
  const workingDays = attendance.filter((a) => a.status !== 'Holiday').length;
  const technologies = Array.from(new Set(dailyLogs.flatMap((l) => l.technologiesUsed || [])));

  return sendSuccess(res, {
    data: {
      internship,
      tasks: enrichedTasks,
      progressUpdates,
      submissions,
      dailyLogs,
      attendance,
      evaluations,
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
        attendanceRate: workingDays > 0 ? Math.round((presentUnits / workingDays) * 100) : 0,
        technologiesLearned: technologies,
      },
    },
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. TASKS, PROGRESS UPDATES, SUBMISSIONS & MENTOR REVIEW
// ─────────────────────────────────────────────────────────────────────────────

export const listTasks = asyncHandler(async (req, res) => {
  const { internshipId, status, priority, search, overdue } = req.query;
  const filter = {};

  if (req.user.role === 'intern') {
    filter.internId = req.user._id;
  } else if (req.user.role === 'mentor') {
    filter.mentorId = req.user._id;
  }

  if (internshipId && mongoose.Types.ObjectId.isValid(internshipId)) {
    filter.internshipId = internshipId;
  }
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { taskCode: { $regex: search, $options: 'i' } },
    ];
  }

  const tasks = await InternTask.find(filter)
    .populate('internId', 'name email avatarUrl')
    .populate('mentorId', 'name email')
    .populate('departmentId', 'name code')
    .populate('internshipId', 'internshipCode')
    .sort({ dueDate: 1, createdAt: -1 })
    .lean();

  let enriched = tasks.map(enrichTask);
  if (overdue === 'true') {
    enriched = enriched.filter((t) => t.isOverdue);
  }

  return sendSuccess(res, { data: enriched });
});

export const getTaskDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new AppError('Invalid task ID', 400);

  const task = await InternTask.findById(id)
    .populate('internId', 'name email avatarUrl')
    .populate('mentorId', 'name email designation')
    .populate('departmentId', 'name code')
    .populate('internshipId', 'internshipCode mentorId internUserId')
    .lean();

  if (!task) throw new AppError('Task not found', 404);
  assertInternshipAccess(req.user, task.internshipId);

  const [progressUpdates, submissions] = await Promise.all([
    TaskProgressUpdate.find({ taskId: id }).sort({ createdAt: -1 }).lean(),
    TaskSubmission.find({ taskId: id })
      .populate('reviewedBy', 'name email')
      .sort({ version: -1 })
      .lean(),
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
  const {
    internshipId,
    internshipIds,
    title,
    description,
    instructions,
    expectedDeliverables,
    category,
    priority,
    startDate,
    dueDate,
    estimatedHours,
    recurrence,
    referenceLinks,
  } = req.body;

  const targetIds = Array.from(
    new Set([...(internshipIds || []), ...(internshipId ? [internshipId] : [])])
  );
  if (targetIds.length === 0) {
    throw new AppError('Please select at least one intern', 400);
  }

  const internships = await Internship.find({ _id: { $in: targetIds } })
    .populate('candidateId', 'fullName email')
    .lean();

  if (internships.length === 0) {
    throw new AppError('Selected intern(s) not found', 404);
  }

  for (const intern of internships) {
    assertInternshipAccess(req.user, intern);
    if (!intern.internUserId) {
      throw new AppError(
        `Intern "${intern.candidateId?.fullName || intern.internshipCode}" does not have an Intern login account yet. Create an Intern user in User Management with their email first.`,
        400
      );
    }
  }

  const uploadedAttachments = await uploadMultipleFiles(req.files || []);
  const createdTasks = [];

  for (const intern of internships) {
    const taskCode = await getNextCode('TSK', 'intern_task_code');
    const task = await InternTask.create({
      taskCode,
      title,
      description,
      instructions,
      expectedDeliverables,
      category,
      priority,
      status: 'Assigned',
      internshipId: intern._id,
      internId: intern.internUserId,
      mentorId: intern.mentorId || req.user._id,
      departmentId: intern.departmentId,
      createdBy: req.user._id,
      startDate: new Date(startDate),
      dueDate: new Date(dueDate),
      estimatedHours,
      recurrence,
      referenceLinks,
      attachments: uploadedAttachments,
    });
    createdTasks.push(task);

    await createNotification({
      recipientId: intern.internUserId,
      title: 'New Task Assigned',
      message: `${req.user.name} assigned "${title}" (${taskCode}) — Due ${new Date(dueDate).toLocaleDateString()}`,
      type: 'task',
      link: `/intern-tasks/${task._id}`,
      relatedEntity: { entityType: 'InternTask', entityId: task._id },
    });

    await recordActivity({
      actor: req.user,
      action: 'INTERN_TASK_ASSIGNED',
      entityType: 'InternTask',
      entityId: task._id,
      newValue: { taskCode, title, internId: intern.internUserId, priority, dueDate },
    });
  }

  return sendSuccess(res, {
    statusCode: 201,
    message:
      createdTasks.length === 1
        ? 'Task assigned successfully'
        : `${createdTasks.length} tasks assigned successfully`,
    data: createdTasks,
  });
});

export const updateTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await InternTask.findById(id);
  if (!existing) throw new AppError('Task not found', 404);

  if (req.user.role === 'mentor' && String(existing.mentorId) !== String(req.user._id)) {
    throw new AppError('You can only edit tasks assigned to your interns', 403);
  }

  const updates = { ...req.body };
  if (updates.startDate) updates.startDate = new Date(updates.startDate);
  if (updates.dueDate) updates.dueDate = new Date(updates.dueDate);

  const updated = await InternTask.findByIdAndUpdate(id, updates, { new: true }).lean();

  await createNotification({
    recipientId: existing.internId,
    title: 'Task Updated',
    message: `${req.user.name} updated instructions/deadline for "${updated.title}" (${updated.taskCode})`,
    type: 'task',
    link: `/intern-tasks/${updated._id}`,
    relatedEntity: { entityType: 'InternTask', entityId: updated._id },
  });

  await recordActivity({
    actor: req.user,
    action: 'INTERN_TASK_UPDATED',
    entityType: 'InternTask',
    entityId: updated._id,
    newValue: updates,
  });

  return sendSuccess(res, { message: 'Task updated', data: enrichTask(updated) });
});

export const internUpdateTaskStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const task = await InternTask.findById(id);
  if (!task) throw new AppError('Task not found', 404);

  if (req.user.role === 'intern' && String(task.internId) !== String(req.user._id)) {
    throw new AppError('You can only update your own assigned tasks', 403);
  }

  if (['Approved', 'Completed'].includes(task.status)) {
    throw new AppError('Completed tasks cannot be modified', 400);
  }

  task.status = status;
  if (status === 'In Progress' && task.progressPercent === 0) {
    task.progressPercent = 10;
  }
  await task.save();

  await recordActivity({
    actor: req.user,
    action: 'INTERN_TASK_STATUS_UPDATED',
    entityType: 'InternTask',
    entityId: task._id,
    newValue: { status },
  });

  return sendSuccess(res, { message: `Task marked as ${status}`, data: enrichTask(task.toObject()) });
});

export const addTaskProgressUpdate = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { workCompleted, progressPercent, timeSpentHours, challenges, nextSteps } = req.body;

  const task = await InternTask.findById(id);
  if (!task) throw new AppError('Task not found', 404);

  if (req.user.role === 'intern' && String(task.internId) !== String(req.user._id)) {
    throw new AppError('You can only update progress on your own tasks', 403);
  }

  const attachments = await uploadMultipleFiles(req.files || []);
  const update = await TaskProgressUpdate.create({
    taskId: task._id,
    internshipId: task.internshipId,
    internId: task.internId,
    workCompleted,
    progressPercent,
    timeSpentHours,
    challenges,
    nextSteps,
    attachments,
  });

  task.progressPercent = progressPercent;
  if (['Assigned', 'Accepted', 'Revision Requested'].includes(task.status)) {
    task.status = 'In Progress';
  }
  await task.save();

  await createNotification({
    recipientId: task.mentorId,
    title: 'Task Progress Updated',
    message: `${req.user.name} logged ${progressPercent}% progress on "${task.title}"`,
    type: 'task',
    link: `/intern-tasks/${task._id}`,
    relatedEntity: { entityType: 'InternTask', entityId: task._id },
  });

  return sendSuccess(res, { statusCode: 201, message: 'Progress update recorded', data: update });
});

export const submitTaskWork = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { completionDescription, workSummary, githubUrl, liveUrl, comments } = req.body;

  const task = await InternTask.findById(id);
  if (!task) throw new AppError('Task not found', 404);

  if (req.user.role === 'intern' && String(task.internId) !== String(req.user._id)) {
    throw new AppError('You can only submit your own assigned tasks', 403);
  }

  const latestSub = await TaskSubmission.findOne({ taskId: task._id }).sort({ version: -1 }).lean();
  const nextVersion = (latestSub?.version || 0) + 1;
  const attachments = await uploadMultipleFiles(req.files || []);

  const submission = await TaskSubmission.create({
    taskId: task._id,
    internshipId: task.internshipId,
    internId: task.internId,
    version: nextVersion,
    completionDescription,
    workSummary,
    githubUrl,
    liveUrl,
    comments,
    attachments,
    reviewStatus: 'Pending Review',
  });

  const isResubmission = task.status === 'Revision Requested' || nextVersion > 1;
  task.status = isResubmission ? 'Resubmitted' : 'Submitted for Review';
  task.progressPercent = 100;
  await task.save();

  await createNotification({
    recipientId: task.mentorId,
    title: isResubmission ? 'Task Resubmitted for Review' : 'Task Submitted for Review',
    message: `${req.user.name} submitted "${task.title}" (v${nextVersion}) for your review.`,
    type: 'task',
    link: `/intern-tasks/${task._id}`,
    relatedEntity: { entityType: 'InternTask', entityId: task._id },
  });

  await notifyRoles({
    roles: ['admin'],
    title: 'Intern Task Submitted',
    message: `${req.user.name} submitted "${task.title}" (${task.taskCode})`,
    type: 'task',
    relatedEntity: { entityType: 'InternTask', entityId: task._id },
  });

  await recordActivity({
    actor: req.user,
    action: isResubmission ? 'INTERN_TASK_RESUBMITTED' : 'INTERN_TASK_SUBMITTED',
    entityType: 'TaskSubmission',
    entityId: submission._id,
    newValue: { taskCode: task.taskCode, version: nextVersion },
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: isResubmission ? 'Task resubmitted for review' : 'Task submitted for review',
    data: submission,
  });
});

export const reviewTaskSubmission = asyncHandler(async (req, res) => {
  const { submissionId } = req.params;
  const { decision, markCompleted, mentorFeedback, improvementSuggestions } = req.body;

  const submission = await TaskSubmission.findById(submissionId);
  if (!submission) throw new AppError('Submission not found', 404);

  const task = await InternTask.findById(submission.taskId);
  if (!task) throw new AppError('Task not found', 404);

  if (req.user.role === 'mentor' && String(task.mentorId) !== String(req.user._id)) {
    throw new AppError('You can only review submissions for your assigned interns', 403);
  }

  submission.reviewStatus = decision;
  submission.mentorFeedback = mentorFeedback;
  submission.improvementSuggestions = improvementSuggestions || '';
  submission.reviewedBy = req.user._id;
  submission.reviewedAt = new Date();
  await submission.save();

  if (decision === 'Approved') {
    task.status = markCompleted ? 'Completed' : 'Approved';
    task.approvedBy = req.user._id;
    task.approvedAt = new Date();
    task.completedAt = new Date();
    task.progressPercent = 100;
  } else {
    task.status = 'Revision Requested';
  }
  await task.save();

  await createNotification({
    recipientId: task.internId,
    title: decision === 'Approved' ? 'Task Submission Approved' : 'Revision Requested',
    message: `${req.user.name} ${decision === 'Approved' ? 'approved' : 'requested revisions on'} "${task.title}": ${mentorFeedback}`,
    type: 'task',
    link: `/intern-tasks/${task._id}`,
    relatedEntity: { entityType: 'InternTask', entityId: task._id },
  });

  await recordActivity({
    actor: req.user,
    action: decision === 'Approved' ? 'TASK_SUBMISSION_APPROVED' : 'TASK_REVISION_REQUESTED',
    entityType: 'TaskSubmission',
    entityId: submission._id,
    newValue: { taskCode: task.taskCode, decision, version: submission.version },
  });

  return sendSuccess(res, { message: `Submission ${decision.toLowerCase()}`, data: submission });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. DAILY WORK BLOGS / INTERNSHIP JOURNAL
// ─────────────────────────────────────────────────────────────────────────────

export const listDailyLogs = asyncHandler(async (req, res) => {
  const { internshipId, dateFrom, dateTo, status, search } = req.query;
  const filter = {};

  if (req.user.role === 'intern') {
    filter.internId = req.user._id;
  } else if (req.user.role === 'mentor') {
    filter.mentorId = req.user._id;
    filter.status = { $ne: 'Draft' };
  }

  if (internshipId && mongoose.Types.ObjectId.isValid(internshipId)) {
    filter.internshipId = internshipId;
  }
  if (status) filter.status = status;
  if (dateFrom || dateTo) {
    filter.reportDate = {};
    if (dateFrom) filter.reportDate.$gte = dateFrom;
    if (dateTo) filter.reportDate.$lte = dateTo;
  }
  if (search) {
    filter.$or = [
      { workSummary: { $regex: search, $options: 'i' } },
      { topicsCovered: { $regex: search, $options: 'i' } },
      { newThingsLearned: { $regex: search, $options: 'i' } },
      { reportDate: { $regex: search, $options: 'i' } },
    ];
  }

  const logs = await DailyWorkLog.find(filter)
    .populate('internId', 'name email avatarUrl')
    .populate('mentorId', 'name email')
    .populate('departmentId', 'name code')
    .populate('tasksWorkedOn', 'taskCode title')
    .populate('reviewedBy', 'name')
    .sort({ reportDate: -1, createdAt: -1 })
    .lean();

  return sendSuccess(res, { data: logs });
});

export const upsertDailyLog = asyncHandler(async (req, res) => {
  const internship = await resolveInternInternship(req.user);
  if (!internship) {
    throw new AppError('No active internship profile linked to your account', 404);
  }

  const {
    reportDate,
    workSummary,
    tasksWorkedOn,
    topicsCovered,
    technologiesUsed,
    problemsFaced,
    solutionsImplemented,
    newThingsLearned,
    timeSpentHours,
    tomorrowsPlan,
    referenceLinks,
    status,
  } = req.body;

  const existing = await DailyWorkLog.findOne({ internId: req.user._id, reportDate });
  if (existing && existing.status === 'Reviewed') {
    throw new AppError('Reviewed daily logs cannot be modified', 400);
  }

  const newAttachments = await uploadMultipleFiles(req.files || []);
  const attachments = [...(existing?.attachments || []), ...newAttachments];

  const doc = await DailyWorkLog.findOneAndUpdate(
    { internId: req.user._id, reportDate },
    {
      $set: {
        internshipId: internship._id,
        internId: req.user._id,
        mentorId: internship.mentorId?._id || internship.mentorId || null,
        departmentId: internship.departmentId?._id || internship.departmentId,
        reportDate,
        workSummary,
        tasksWorkedOn,
        topicsCovered,
        technologiesUsed,
        problemsFaced,
        solutionsImplemented,
        newThingsLearned,
        timeSpentHours,
        tomorrowsPlan,
        referenceLinks,
        attachments,
        status,
      },
    },
    { upsert: true, new: true }
  );

  if (status === 'Submitted' && (internship.mentorId?._id || internship.mentorId)) {
    await createNotification({
      recipientId: internship.mentorId?._id || internship.mentorId,
      title: 'Daily Work Blog Submitted',
      message: `${req.user.name} submitted their daily work report for ${reportDate}`,
      type: 'daily_log',
      link: '/daily-logs',
      relatedEntity: { entityType: 'DailyWorkLog', entityId: doc._id },
    });
  }

  await recordActivity({
    actor: req.user,
    action: status === 'Draft' ? 'DAILY_LOG_DRAFT_SAVED' : 'DAILY_LOG_SUBMITTED',
    entityType: 'DailyWorkLog',
    entityId: doc._id,
    newValue: { reportDate, status },
  });

  return sendSuccess(res, {
    statusCode: existing ? 200 : 201,
    message: status === 'Draft' ? 'Daily report saved as draft' : 'Daily work report submitted',
    data: doc,
  });
});

export const reviewDailyLog = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { mentorComment } = req.body;

  const log = await DailyWorkLog.findById(id);
  if (!log) throw new AppError('Daily work log not found', 404);

  if (req.user.role === 'mentor' && String(log.mentorId) !== String(req.user._id)) {
    throw new AppError('You can only review logs of your assigned interns', 403);
  }

  log.mentorComment = mentorComment;
  log.status = 'Reviewed';
  log.reviewedBy = req.user._id;
  log.reviewedAt = new Date();
  await log.save();

  await createNotification({
    recipientId: log.internId,
    title: 'Mentor Commented on Daily Log',
    message: `${req.user.name} reviewed your ${log.reportDate} report: ${mentorComment}`,
    type: 'daily_log',
    link: '/daily-logs',
    relatedEntity: { entityType: 'DailyWorkLog', entityId: log._id },
  });

  return sendSuccess(res, { message: 'Daily report reviewed', data: log });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. ATTENDANCE, EVALUATIONS, ATTACHMENTS & CSV EXPORT
// ─────────────────────────────────────────────────────────────────────────────

export const listAttendance = asyncHandler(async (req, res) => {
  const { internshipId, dateFrom, dateTo } = req.query;
  const filter = {};

  if (req.user.role === 'intern') {
    filter.internId = req.user._id;
  } else if (req.user.role === 'mentor') {
    const myInternships = await Internship.find({ mentorId: req.user._id }).select('_id').lean();
    filter.internshipId = { $in: myInternships.map((i) => i._id) };
  }

  if (internshipId && mongoose.Types.ObjectId.isValid(internshipId)) {
    filter.internshipId = internshipId;
  }
  if (dateFrom || dateTo) {
    filter.date = {};
    if (dateFrom) filter.date.$gte = dateFrom;
    if (dateTo) filter.date.$lte = dateTo;
  }

  const records = await InternAttendance.find(filter)
    .populate('internId', 'name email')
    .populate('internshipId', 'internshipCode')
    .populate('updatedBy', 'name')
    .sort({ date: -1 })
    .lean();

  const presentUnits = records.reduce(
    (sum, r) => sum + (r.status === 'Present' ? 1 : r.status === 'Half Day' ? 0.5 : 0),
    0
  );
  const workingDays = records.filter((r) => r.status !== 'Holiday').length;

  return sendSuccess(res, {
    data: {
      records,
      summary: {
        totalDays: records.length,
        present: records.filter((r) => r.status === 'Present').length,
        halfDay: records.filter((r) => r.status === 'Half Day').length,
        absent: records.filter((r) => r.status === 'Absent').length,
        leave: records.filter((r) => r.status === 'Leave').length,
        holiday: records.filter((r) => r.status === 'Holiday').length,
        attendanceRate: workingDays > 0 ? Math.round((presentUnits / workingDays) * 100) : 0,
      },
    },
  });
});

export const markAttendance = asyncHandler(async (req, res) => {
  const { internshipId, date, status, notes, auditNote } = req.body;
  let internship;

  if (req.user.role === 'intern') {
    const todayYMD = getLocalYMD();
    if (date !== todayYMD) {
      throw new AppError('Interns can only mark attendance for today', 403);
    }
    if (!['Present', 'Half Day', 'Leave'].includes(status)) {
      throw new AppError('Interns can mark Present, Half Day, or Leave only', 403);
    }
    internship = await resolveInternInternship(req.user);
    if (!internship) throw new AppError('No internship linked to your account', 404);
  } else {
    internship = await Internship.findById(internshipId).lean();
    assertInternshipAccess(req.user, internship);
    if (!internship.internUserId) {
      throw new AppError('Intern login account is not linked to this internship', 400);
    }
  }

  const internUserId = internship.internUserId?._id || internship.internUserId;
  const existing = await InternAttendance.findOne({ internId: internUserId, date });

  const record = await InternAttendance.findOneAndUpdate(
    { internId: internUserId, date },
    {
      $set: {
        internshipId: internship._id,
        internId: internUserId,
        date,
        status,
        notes,
        ...(existing
          ? { updatedBy: req.user._id, auditNote: auditNote || 'Updated attendance record' }
          : { markedBy: req.user._id }),
      },
    },
    { upsert: true, new: true }
  );

  await recordActivity({
    actor: req.user,
    action: existing ? 'ATTENDANCE_CORRECTED' : 'ATTENDANCE_MARKED',
    entityType: 'InternAttendance',
    entityId: record._id,
    oldValue: existing ? { status: existing.status } : null,
    newValue: { date, status, auditNote },
  });

  return sendSuccess(res, {
    statusCode: existing ? 200 : 201,
    message: `Attendance marked as ${status} for ${date}`,
    data: record,
  });
});

export const createEvaluation = asyncHandler(async (req, res) => {
  const { internshipId, ...rest } = req.body;
  const internship = await Internship.findById(internshipId).lean();
  assertInternshipAccess(req.user, internship);

  if (!internship.internUserId) {
    throw new AppError('Intern login account is not linked to this internship', 400);
  }

  const evaluation = await InternEvaluation.create({
    internshipId: internship._id,
    internId: internship.internUserId,
    mentorId: req.user._id,
    ...rest,
  });

  await createNotification({
    recipientId: internship.internUserId,
    title: 'New Performance Evaluation',
    message: `${req.user.name} added a performance evaluation (${rest.periodLabel}) — Overall: ${rest.overallScore}/5`,
    type: 'internship',
    link: '/intern',
    relatedEntity: { entityType: 'InternEvaluation', entityId: evaluation._id },
  });

  return sendSuccess(res, { statusCode: 201, message: 'Evaluation saved', data: evaluation });
});

export const exportInternshipReportCsv = asyncHandler(async (req, res) => {
  const { reportType = 'interns', dateFrom, dateTo } = req.query;
  const escapeCsv = (val) => {
    const str = String(val ?? '');
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };

  let headers = [];
  let rows = [];

  if (reportType === 'tasks') {
    const filter = req.user.role === 'mentor' ? { mentorId: req.user._id } : {};
    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) filter.createdAt.$gte = new Date(dateFrom);
      if (dateTo) filter.createdAt.$lte = new Date(`${dateTo}T23:59:59.999Z`);
    }
    const tasks = await InternTask.find(filter)
      .populate('internId', 'name email')
      .populate('mentorId', 'name')
      .populate('departmentId', 'name')
      .sort({ dueDate: -1 })
      .lean();
    headers = ['Task ID', 'Title', 'Intern', 'Mentor', 'Department', 'Priority', 'Status', 'Due Date', 'Progress %'];
    rows = tasks.map((t) => [
      t.taskCode,
      t.title,
      t.internId?.name || '',
      t.mentorId?.name || '',
      t.departmentId?.name || '',
      t.priority,
      t.status,
      t.dueDate ? new Date(t.dueDate).toISOString().split('T')[0] : '',
      t.progressPercent ?? 0,
    ]);
  } else {
    const filter = req.user.role === 'mentor' ? { mentorId: req.user._id } : {};
    const internships = await Internship.find(filter)
      .populate('candidateId', 'fullName email')
      .populate('departmentId', 'name')
      .populate('positionId', 'title')
      .populate('mentorId', 'name')
      .lean();
    const tasks = await InternTask.find().lean();
    const attendance = await InternAttendance.find().lean();
    headers = ['Internship Code', 'Intern Name', 'Department', 'Position', 'Mentor', 'Status', 'Total Tasks', 'Completed Tasks', 'Present Days'];
    rows = internships.map((i) => {
      const iTasks = tasks.filter((t) => String(t.internshipId) === String(i._id));
      const iCompleted = iTasks.filter((t) => ['Approved', 'Completed'].includes(t.status)).length;
      const iPresent = attendance.filter((a) => String(a.internshipId) === String(i._id) && a.status === 'Present').length;
      return [
        i.internshipCode,
        i.candidateId?.fullName || '',
        i.departmentId?.name || '',
        i.positionId?.title || '',
        i.mentorId?.name || '',
        i.status,
        iTasks.length,
        iCompleted,
        iPresent,
      ];
    });
  }

  const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="hireflow-${reportType}-report.csv"`);
  return res.send(csv);
});

export const serveAttachmentFile = asyncHandler(async (req, res) => {
  const filePath = getLocalAttachmentPath(req.params.fileName);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Attachment not found', 404);
  }
  return res.sendFile(filePath);
});
