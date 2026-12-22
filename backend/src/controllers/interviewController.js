import { Interview } from '../models/Interview.js';
import { Feedback } from '../models/Feedback.js';
import { Candidate } from '../models/Candidate.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';
import { createNotification } from '../services/notificationService.js';
import { sendEmail, buildInterviewScheduledEmail } from '../services/emailService.js';

export const listInterviews = asyncHandler(async (req, res) => {
  const { tab = 'all', status, interviewerId, candidateId, page = 1, limit = 20 } = req.query;
  const filter = {};

  if (req.user.role === 'interviewer') {
    filter.interviewerId = req.user._id;
  } else if (interviewerId) {
    filter.interviewerId = interviewerId;
  }

  if (candidateId) filter.candidateId = candidateId;
  if (status) filter.status = status;

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (tab === 'upcoming') {
    filter.status = 'scheduled';
    filter.scheduledAt = { $gte: now };
  } else if (tab === 'today') {
    filter.status = 'scheduled';
    filter.scheduledAt = { $gte: startOfDay, $lte: endOfDay };
  } else if (tab === 'completed') {
    filter.status = 'completed';
  } else if (tab === 'cancelled') {
    filter.status = 'cancelled';
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));
  const skip = (pageNum - 1) * limitNum;

  const [interviews, total] = await Promise.all([
    Interview.find(filter)
      .populate('candidateId', 'candidateCode fullName email phone resumeUrl stage')
      .populate('jobId', 'title')
      .populate('departmentId', 'name code')
      .populate('interviewerId', 'name email')
      .sort({ scheduledAt: tab === 'upcoming' || tab === 'today' ? 1 : -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Interview.countDocuments(filter),
  ]);

  const interviewIds = interviews.map((i) => i._id);
  const feedbacks = await Feedback.find({ interviewId: { $in: interviewIds } })
    .select('interviewId recommendation ratings submittedAt')
    .lean();
  const feedbackMap = new Map(feedbacks.map((f) => [String(f.interviewId), f]));

  const enriched = interviews.map((i) => ({
    ...i,
    feedback: feedbackMap.get(String(i._id)) || null,
  }));

  return sendSuccess(res, {
    data: enriched,
    meta: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  });
});

export const checkInterviewerConflict = asyncHandler(async (req, res) => {
  const { interviewerId, scheduledAt, endAt, excludeInterviewId } = req.query;
  if (!interviewerId || !scheduledAt || !endAt) {
    throw new AppError('interviewerId, scheduledAt, and endAt are required', 400);
  }

  const start = new Date(scheduledAt);
  const end = new Date(endAt);

  const filter = {
    interviewerId,
    status: 'scheduled',
    scheduledAt: { $lt: end },
    endAt: { $gt: start },
  };
  if (excludeInterviewId) {
    filter._id = { $ne: excludeInterviewId };
  }

  const conflicts = await Interview.find(filter)
    .populate('candidateId', 'fullName candidateCode')
    .select('roundName scheduledAt endAt candidateId')
    .lean();

  return sendSuccess(res, {
    data: {
      hasConflict: conflicts.length > 0,
      conflicts,
    },
  });
});

export const scheduleInterview = asyncHandler(async (req, res) => {
  const {
    candidateId,
    jobId,
    interviewerId,
    roundName,
    customRoundName,
    scheduledAt,
    endAt,
    meetingPlatform,
    meetingLink,
    notes,
    ignoreConflict,
  } = req.body;

  const candidate = await Candidate.findById(candidateId);
  if (!candidate) {
    throw new AppError('Candidate not found', 404);
  }

  const interviewer = await User.findById(interviewerId);
  if (!interviewer || !interviewer.isActive) {
    throw new AppError('Selected interviewer not found or inactive', 404);
  }

  const start = new Date(scheduledAt);
  const end = new Date(endAt);

  if (!ignoreConflict) {
    const conflicts = await Interview.find({
      interviewerId,
      status: 'scheduled',
      scheduledAt: { $lt: end },
      endAt: { $gt: start },
    })
      .populate('candidateId', 'fullName')
      .lean();

    if (conflicts.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Interviewer has a scheduling conflict during this time slot',
        data: { conflicts },
      });
    }
  }

  const interview = await Interview.create({
    candidateId,
    jobId: jobId || candidate.jobId,
    departmentId: candidate.departmentId,
    interviewerId,
    roundName,
    customRoundName,
    scheduledAt: start,
    endAt: end,
    meetingPlatform,
    meetingLink,
    notes,
    createdBy: req.user._id,
  });

  if (candidate.stage === 'Applied' || candidate.stage === 'Screening') {
    candidate.stage = 'Interview';
    await candidate.save();
  }

  await recordActivity({
    actor: req.user,
    action: 'INTERVIEW_SCHEDULED',
    entityType: 'Interview',
    entityId: interview._id,
    newValue: {
      candidate: candidate.fullName,
      interviewer: interviewer.name,
      roundName,
      scheduledAt: start,
    },
  });

  await createNotification({
    recipientId: interviewer._id,
    title: 'New Interview Assigned',
    message: `${roundName} with ${candidate.fullName} scheduled for ${start.toLocaleString()}`,
    type: 'interview',
    relatedEntity: { entityType: 'Interview', entityId: interview._id },
  });

  const populated = await Interview.findById(interview._id)
    .populate('candidateId', 'candidateCode fullName email phone')
    .populate('jobId', 'title')
    .populate('departmentId', 'name code')
    .populate('interviewerId', 'name email')
    .lean();

  const { html, text } = buildInterviewScheduledEmail({
    interviewerName: interviewer.name,
    candidateName: populated.candidateId?.fullName || candidate.fullName,
    candidateCode: populated.candidateId?.candidateCode || candidate.candidateCode,
    candidateEmail: populated.candidateId?.email || candidate.email,
    candidatePhone: populated.candidateId?.phone || candidate.phone,
    jobTitle: populated.jobId?.title || '',
    departmentName: populated.departmentId?.name || '',
    roundName: customRoundName ? `${roundName} (${customRoundName})` : roundName,
    scheduledAt: start,
    endAt: end,
    meetingPlatform,
    meetingLink,
    notes,
    scheduledByName: req.user.name,
  });

  const emailResult = await sendEmail({
    to: interviewer.email,
    subject: `HireFlow: ${roundName} Scheduled — ${candidate.fullName}`,
    html,
    text,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Interview scheduled successfully',
    data: { interview: populated, emailNotification: emailResult },
  });
});

export const updateInterview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await Interview.findById(id);
  if (!existing) {
    throw new AppError('Interview not found', 404);
  }

  const updates = { ...req.body };
  if (updates.scheduledAt) updates.scheduledAt = new Date(updates.scheduledAt);
  if (updates.endAt) updates.endAt = new Date(updates.endAt);

  const updated = await Interview.findByIdAndUpdate(id, updates, { new: true })
    .populate('candidateId', 'candidateCode fullName email')
    .populate('jobId', 'title')
    .populate('departmentId', 'name code')
    .populate('interviewerId', 'name email')
    .lean();

  await recordActivity({
    actor: req.user,
    action: updates.status === 'cancelled' ? 'INTERVIEW_CANCELLED' : 'INTERVIEW_UPDATED',
    entityType: 'Interview',
    entityId: updated._id,
    oldValue: { status: existing.status, scheduledAt: existing.scheduledAt },
    newValue: { status: updated.status, scheduledAt: updated.scheduledAt },
  });

  return sendSuccess(res, {
    message: 'Interview updated successfully',
    data: updated,
  });
});

export const submitFeedback = asyncHandler(async (req, res) => {
  const { interviewId, ratings, recommendation, notes } = req.body;

  const interview = await Interview.findById(interviewId).populate('candidateId', 'fullName');
  if (!interview) {
    throw new AppError('Interview not found', 404);
  }

  // Only the assigned interviewer can submit their scorecard
  if (interview.interviewerId.toString() !== req.user._id.toString()) {
    throw new AppError('Only the assigned interviewer can submit feedback for this interview', 403);
  }

  const feedback = await Feedback.findOneAndUpdate(
    { interviewId },
    {
      interviewId,
      candidateId: interview.candidateId._id,
      interviewerId: req.user._id,
      ratings,
      recommendation,
      notes,
      submittedAt: new Date(),
    },
    { upsert: true, new: true, runValidators: true }
  );

  if (interview.status === 'scheduled') {
    interview.status = 'completed';
    await interview.save();
  }

  await recordActivity({
    actor: req.user,
    action: 'FEEDBACK_SUBMITTED',
    entityType: 'Feedback',
    entityId: feedback._id,
    newValue: {
      candidate: interview.candidateId.fullName,
      recommendation,
      overall: ratings.overallPerformance,
    },
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Interview feedback submitted successfully',
    data: feedback,
  });
});

export const getInterviewFeedback = asyncHandler(async (req, res) => {
  const { interviewId } = req.params;
  const interview = await Interview.findById(interviewId).lean();
  if (!interview) {
    throw new AppError('Interview not found', 404);
  }

  if (
    req.user.role === 'interviewer' &&
    interview.interviewerId.toString() !== req.user._id.toString()
  ) {
    throw new AppError('You do not have permission to view this feedback', 403);
  }

  const feedback = await Feedback.findOne({ interviewId })
    .populate('interviewerId', 'name email')
    .lean();

  return sendSuccess(res, { data: feedback });
});
