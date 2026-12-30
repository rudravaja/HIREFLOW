import mongoose from 'mongoose';
import { Interview } from '../models/Interview.js';
import { Feedback } from '../models/Feedback.js';
import { Candidate } from '../models/Candidate.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';
import { createNotification } from '../services/notificationService.js';
import { getSignedResumeUrl } from '../services/storageService.js';
import {
  detectInterviewConflicts,
  buildConflictLockKeys,
  withSchedulingLocks,
} from '../services/interviewConflictService.js';
import { env } from '../config/env.js';
import {
  sendEmail,
  buildInterviewCandidateEmail,
  buildInterviewInterviewerEmail,
  buildInterviewRescheduledEmail,
  buildInterviewCancelledEmail,
  resolveMeetingUrl,
} from '../services/emailService.js';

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
      .sort({ createdAt: -1 })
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
  const { interviewerId, candidateId, scheduledAt, endAt, excludeInterviewId, timeZone } = req.query;
  if ((!interviewerId && !candidateId) || !scheduledAt || !endAt) {
    throw new AppError('At least one of interviewerId or candidateId, plus scheduledAt and endAt, are required', 400);
  }
  if (interviewerId && !mongoose.Types.ObjectId.isValid(interviewerId)) {
    throw new AppError('Invalid interviewer ID', 400);
  }
  if (candidateId && !mongoose.Types.ObjectId.isValid(candidateId)) {
    throw new AppError('Invalid candidate ID', 400);
  }
  if (excludeInterviewId && !mongoose.Types.ObjectId.isValid(excludeInterviewId)) {
    throw new AppError('Invalid interview ID', 400);
  }

  const start = new Date(scheduledAt);
  const end = new Date(endAt);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new AppError('Invalid interview date or time', 400);
  }
  if (end <= start) {
    throw new AppError('End time must be after start time', 400);
  }

  const interviewer =
    interviewerId ? await User.findById(interviewerId).select('name').lean() : null;

  const conflictReport = await detectInterviewConflicts({
    interviewerId,
    candidateId,
    scheduledAt: start,
    endAt: end,
    excludeInterviewId,
    interviewerName: interviewer?.name,
    timeZone,
  });

  return sendSuccess(res, {
    data: conflictReport,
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
    timeZone,
  } = req.body;

  if (!mongoose.Types.ObjectId.isValid(candidateId)) {
    throw new AppError('Invalid candidate ID', 400);
  }
  if (!mongoose.Types.ObjectId.isValid(interviewerId)) {
    throw new AppError('Invalid interviewer ID', 400);
  }

  const [candidate, interviewer] = await Promise.all([
    Candidate.findById(candidateId),
    User.findById(interviewerId),
  ]);
  if (!candidate) {
    throw new AppError('Candidate not found', 404);
  }
  if (!interviewer || !interviewer.isActive) {
    throw new AppError('Selected interviewer not found or inactive', 404);
  }

  const start = new Date(scheduledAt);
  const end = new Date(endAt);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new AppError('Invalid interview date or time', 400);
  }
  if (start <= new Date()) {
    throw new AppError('Please select a future date and time for the meeting.', 400);
  }
  if (end <= start) {
    throw new AppError('End time must be after start time', 400);
  }

  const normalizedMeetingLink = resolveMeetingUrl(meetingPlatform, meetingLink);

  const lockKeys = buildConflictLockKeys({
    interviewerIds: [interviewerId],
    candidateIds: [candidateId],
  });

  const lockResult = await withSchedulingLocks(lockKeys, async () => {
    const conflictReport = await detectInterviewConflicts({
      interviewerId,
      candidateId,
      scheduledAt: start,
      endAt: end,
      interviewerName: interviewer.name,
      timeZone,
    });

    if (conflictReport.hasConflict) {
      return { conflictReport, interview: null };
    }

    const created = await Interview.create({
      candidateId,
      jobId: jobId || candidate.jobId,
      departmentId: candidate.departmentId,
      interviewerId,
      roundName,
      customRoundName,
      scheduledAt: start,
      endAt: end,
      meetingPlatform,
      meetingLink: normalizedMeetingLink,
      notes,
      createdBy: req.user._id,
    });

    return { conflictReport: null, interview: created };
  });

  if (lockResult.conflictReport) {
    return res.status(409).json({
      success: false,
      message: lockResult.conflictReport.message,
      data: lockResult.conflictReport,
    });
  }

  const interview = lockResult.interview;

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
    .populate('candidateId', 'candidateCode fullName email phone resumeUrl')
    .populate('jobId', 'title')
    .populate('departmentId', 'name code')
    .populate('interviewerId', 'name email')
    .lean();

  const roundLabel = customRoundName ? `${roundName} (${customRoundName})` : roundName;
  const jobTitle = populated.jobId?.title || 'Applied Position';
  const departmentName = populated.departmentId?.name || '';

  const candEmailContent = buildInterviewCandidateEmail({
    candidateName: populated.candidateId?.fullName || candidate.fullName,
    jobTitle,
    departmentName,
    roundName: roundLabel,
    scheduledAt: start,
    endAt: end,
    interviewerName: interviewer.name,
    meetingPlatform,
    meetingLink: normalizedMeetingLink,
  });

  const rawResumeUrl = populated.candidateId?.resumeUrl || candidate.resumeUrl;
  const safeResumeUrl = rawResumeUrl
    ? rawResumeUrl.startsWith('http')
      ? getSignedResumeUrl(candidate.resumePublicId, rawResumeUrl)
      : `${env.clientUrl}/candidates/${candidate._id}`
    : '';

  const intEmailContent = buildInterviewInterviewerEmail({
    interviewerName: interviewer.name,
    candidateName: populated.candidateId?.fullName || candidate.fullName,
    candidateEmail: populated.candidateId?.email || candidate.email,
    candidatePhone: populated.candidateId?.phone || candidate.phone,
    resumeUrl: safeResumeUrl,
    jobTitle,
    departmentName,
    roundName: roundLabel,
    scheduledAt: start,
    endAt: end,
    meetingPlatform,
    meetingLink: normalizedMeetingLink,
    notes,
    scheduledByName: req.user.name,
  });

  const [candEmailRes, intEmailRes] = await Promise.all([
    sendEmail({
      to: candidate.email,
      ...candEmailContent,
      eventType: 'INTERVIEW_SCHEDULED_CANDIDATE',
      entityType: 'Interview',
      entityId: interview._id,
      dedupeKey: `interview_scheduled_candidate:${interview._id}`,
    }),
    sendEmail({
      to: interviewer.email,
      ...intEmailContent,
      eventType: 'INTERVIEW_SCHEDULED_INTERVIEWER',
      entityType: 'Interview',
      entityId: interview._id,
      dedupeKey: `interview_scheduled_interviewer:${interview._id}`,
    }),
  ]);

  const emailResult = {
    sent: Boolean(candEmailRes.sent || intEmailRes.sent),
    candidate: candEmailRes,
    interviewer: intEmailRes,
    reason: intEmailRes.reason || candEmailRes.reason,
  };

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Interview scheduled successfully',
    data: { interview: populated, emailNotification: emailResult },
  });
});

export const updateInterview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid interview ID', 400);
  }

  const existing = await Interview.findById(id);
  if (!existing) {
    throw new AppError('Interview not found', 404);
  }

  const { timeZone, ...bodyUpdates } = req.body;
  const updates = { ...bodyUpdates };

  if (updates.scheduledAt !== undefined) updates.scheduledAt = new Date(updates.scheduledAt);
  if (updates.endAt !== undefined) updates.endAt = new Date(updates.endAt);

  const nextStart = updates.scheduledAt || existing.scheduledAt;
  const nextEnd = updates.endAt || existing.endAt;
  const nextStatus = updates.status || existing.status;
  const nextCandidateId = updates.candidateId || String(existing.candidateId);
  const nextInterviewerId = updates.interviewerId || String(existing.interviewerId);

  if (Number.isNaN(new Date(nextStart).getTime()) || Number.isNaN(new Date(nextEnd).getTime())) {
    throw new AppError('Invalid interview date or time', 400);
  }
  if (new Date(nextEnd) <= new Date(nextStart)) {
    throw new AppError('End time must be after start time', 400);
  }

  const isReschedulingTime =
    updates.scheduledAt &&
    updates.scheduledAt.getTime() !== new Date(existing.scheduledAt).getTime();
  if (
    isReschedulingTime &&
    nextStatus !== 'completed' &&
    nextStatus !== 'cancelled' &&
    updates.scheduledAt <= new Date()
  ) {
    throw new AppError('Please select a future date and time for the meeting.', 400);
  }

  let nextInterviewerName;
  if (updates.interviewerId && String(updates.interviewerId) !== String(existing.interviewerId)) {
    if (!mongoose.Types.ObjectId.isValid(updates.interviewerId)) {
      throw new AppError('Invalid interviewer ID', 400);
    }
    const newInterviewer = await User.findById(updates.interviewerId).select('name isActive').lean();
    if (!newInterviewer || !newInterviewer.isActive) {
      throw new AppError('Selected interviewer not found or inactive', 404);
    }
    nextInterviewerName = newInterviewer.name;
  } else {
    const curInterviewer = await User.findById(nextInterviewerId).select('name').lean();
    nextInterviewerName = curInterviewer?.name;
  }

  if (updates.candidateId && String(updates.candidateId) !== String(existing.candidateId)) {
    if (!mongoose.Types.ObjectId.isValid(updates.candidateId)) {
      throw new AppError('Invalid candidate ID', 400);
    }
    const newCandidate = await Candidate.findById(updates.candidateId).select('jobId departmentId').lean();
    if (!newCandidate) {
      throw new AppError('Selected candidate not found', 404);
    }
    if (!updates.jobId) updates.jobId = newCandidate.jobId;
    updates.departmentId = newCandidate.departmentId;
  }

  if (updates.meetingLink !== undefined || updates.meetingPlatform !== undefined) {
    updates.meetingLink = resolveMeetingUrl(
      updates.meetingPlatform || existing.meetingPlatform,
      updates.meetingLink !== undefined ? updates.meetingLink : existing.meetingLink
    );
  }

  const lockKeys = buildConflictLockKeys({
    interviewerIds: [existing.interviewerId, nextInterviewerId],
    candidateIds: [existing.candidateId, nextCandidateId],
  });

  const lockResult = await withSchedulingLocks(lockKeys, async () => {
    // Only active 'scheduled' interviews need overlap validation; cancelling/completing never conflicts.
    if (nextStatus === 'scheduled') {
      const conflictReport = await detectInterviewConflicts({
        interviewerId: nextInterviewerId,
        candidateId: nextCandidateId,
        scheduledAt: nextStart,
        endAt: nextEnd,
        excludeInterviewId: existing._id,
        interviewerName: nextInterviewerName,
        timeZone,
      });

      if (conflictReport.hasConflict) {
        return { conflictReport, updated: null };
      }
    }

    const updatedDoc = await Interview.findByIdAndUpdate(id, updates, { new: true })
      .populate('candidateId', 'candidateCode fullName email')
      .populate('jobId', 'title')
      .populate('departmentId', 'name code')
      .populate('interviewerId', 'name email')
      .lean();

    return { conflictReport: null, updated: updatedDoc };
  });

  if (lockResult.conflictReport) {
    return res.status(409).json({
      success: false,
      message: lockResult.conflictReport.message,
      data: lockResult.conflictReport,
    });
  }

  const updated = lockResult.updated;

  await recordActivity({
    actor: req.user,
    action: updates.status === 'cancelled' ? 'INTERVIEW_CANCELLED' : 'INTERVIEW_UPDATED',
    entityType: 'Interview',
    entityId: updated._id,
    oldValue: { status: existing.status, scheduledAt: existing.scheduledAt },
    newValue: { status: updated.status, scheduledAt: updated.scheduledAt },
  });

  const roundLabel = updated.customRoundName
    ? `${updated.roundName} (${updated.customRoundName})`
    : updated.roundName;
  const jobTitle = updated.jobId?.title || 'Applied Position';

  if (existing.status !== 'cancelled' && updated.status === 'cancelled') {
    const candCancel = buildInterviewCancelledEmail({
      recipientName: updated.candidateId?.fullName || 'Candidate',
      isCandidate: true,
      candidateName: updated.candidateId?.fullName || 'Candidate',
      jobTitle,
      roundName: roundLabel,
      scheduledAt: updated.scheduledAt,
      endAt: updated.endAt,
    });
    const intCancel = buildInterviewCancelledEmail({
      recipientName: updated.interviewerId?.name || 'Interviewer',
      isCandidate: false,
      candidateName: updated.candidateId?.fullName || 'Candidate',
      jobTitle,
      roundName: roundLabel,
      scheduledAt: updated.scheduledAt,
      endAt: updated.endAt,
    });

    // Dispatch cancellation emails in the background so cancelling responds immediately
    void Promise.all([
      sendEmail({
        to: updated.candidateId?.email,
        ...candCancel,
        eventType: 'INTERVIEW_CANCELLED_CANDIDATE',
        entityType: 'Interview',
        entityId: updated._id,
        dedupeKey: `interview_cancelled_cand:${updated._id}`,
      }),
      sendEmail({
        to: updated.interviewerId?.email,
        ...intCancel,
        eventType: 'INTERVIEW_CANCELLED_INTERVIEWER',
        entityType: 'Interview',
        entityId: updated._id,
        dedupeKey: `interview_cancelled_int:${updated._id}`,
      }),
    ]).catch((err) => {
      console.error('Background interview cancel email error:', err.message);
    });
  } else {
    const startChanged =
      new Date(updated.scheduledAt).getTime() !== new Date(existing.scheduledAt).getTime();
    const endChanged =
      new Date(updated.endAt).getTime() !== new Date(existing.endAt).getTime();
    const candidateChanged =
      String(updated.candidateId?._id || updated.candidateId || '') !==
      String(existing.candidateId || '');
    const interviewerChanged =
      String(updated.interviewerId?._id || updated.interviewerId || '') !==
      String(existing.interviewerId || '');
    const roundChanged =
      (updated.roundName || '') !== (existing.roundName || '') ||
      (updated.customRoundName || '') !== (existing.customRoundName || '');
    const platformChanged =
      (updated.meetingPlatform || '') !== (existing.meetingPlatform || '');
    const linkChanged =
      (updated.meetingLink || '').trim() !== (existing.meetingLink || '').trim();
    const notesChanged =
      (updated.notes || '').trim() !== (existing.notes || '').trim();

    const anyScheduleDetailChanged =
      startChanged ||
      endChanged ||
      candidateChanged ||
      interviewerChanged ||
      roundChanged ||
      platformChanged ||
      linkChanged ||
      notesChanged;

    if (anyScheduleDetailChanged && updated.status === 'scheduled') {
      const changeStamp = Date.now();
      const candResched = buildInterviewRescheduledEmail({
        recipientName: updated.candidateId?.fullName || 'Candidate',
        isCandidate: true,
        candidateName: updated.candidateId?.fullName || 'Candidate',
        jobTitle,
        roundName: roundLabel,
        previousStart: existing.scheduledAt,
        previousEnd: existing.endAt,
        newStart: updated.scheduledAt,
        newEnd: updated.endAt,
        interviewerName: updated.interviewerId?.name || 'Interviewer',
        meetingPlatform: updated.meetingPlatform,
        meetingLink: updated.meetingLink,
      });
      const intResched = buildInterviewRescheduledEmail({
        recipientName: updated.interviewerId?.name || 'Interviewer',
        isCandidate: false,
        candidateName: updated.candidateId?.fullName || 'Candidate',
        jobTitle,
        roundName: roundLabel,
        previousStart: existing.scheduledAt,
        previousEnd: existing.endAt,
        newStart: updated.scheduledAt,
        newEnd: updated.endAt,
        interviewerName: updated.interviewerId?.name || 'Interviewer',
        meetingPlatform: updated.meetingPlatform,
        meetingLink: updated.meetingLink,
        notes: updated.notes,
      });

      // Dispatch updated interview emails asynchronously so Save Changes responds immediately
      void Promise.all([
        sendEmail({
          to: updated.candidateId?.email,
          ...candResched,
          eventType: 'INTERVIEW_RESCHEDULED_CANDIDATE',
          entityType: 'Interview',
          entityId: updated._id,
          dedupeKey: `interview_updated_cand:${updated._id}:${changeStamp}`,
        }),
        sendEmail({
          to: updated.interviewerId?.email,
          ...intResched,
          eventType: 'INTERVIEW_RESCHEDULED_INTERVIEWER',
          entityType: 'Interview',
          entityId: updated._id,
          dedupeKey: `interview_updated_int:${updated._id}:${changeStamp}`,
        }),
      ]).catch((err) => {
        console.error('Background interview update email error:', err.message);
      });
    }
  }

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
