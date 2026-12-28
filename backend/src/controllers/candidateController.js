import mongoose from 'mongoose';
import fs from 'fs';
import { Candidate, CANDIDATE_STAGES } from '../models/Candidate.js';
import { Interview } from '../models/Interview.js';
import { Feedback } from '../models/Feedback.js';
import { Internship } from '../models/Internship.js';
import { Employee } from '../models/Employee.js';
import { Onboarding } from '../models/Onboarding.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { withSchedulingLocks } from '../services/interviewConflictService.js';
import { getNextCode } from '../models/Counter.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';
import {
  uploadResumeFile,
  getLocalResumePath,
  deleteResumeFile,
  fetchCloudinaryResumeBuffer,
} from '../services/storageService.js';
import {
  sendEmail,
  buildCandidateWelcomeEmail,
  buildCandidateStatusEmail,
} from '../services/emailService.js';

const buildCandidateFilter = async (req) => {
  const {
    search,
    departmentId,
    jobId,
    stage,
    source,
    dateFrom,
    dateTo,
    includeArchived,
    archived,
  } = req.query;

  const filter = {};
  if (archived === 'true') {
    filter.isArchived = true;
  } else if (includeArchived !== 'true') {
    filter.isArchived = false;
  }

  if (req.user.role === 'interviewer') {
    const assignedIds = await Interview.distinct('candidateId', {
      interviewerId: req.user._id,
    });
    filter._id = { $in: assignedIds };
  }

  if (departmentId) filter.departmentId = departmentId;
  if (jobId) filter.jobId = jobId;
  if (stage) filter.stage = stage;
  if (source === 'website') {
    filter.source = 'website';
  } else if (source === 'manual') {
    filter.source = { $ne: 'website' };
  }

  if (dateFrom || dateTo) {
    filter.appliedAt = {};
    if (dateFrom) filter.appliedAt.$gte = new Date(dateFrom);
    if (dateTo) {
      const end = new Date(dateTo);
      end.setHours(23, 59, 59, 999);
      filter.appliedAt.$lte = end;
    }
  }

  if (search) {
    filter.$or = [
      { fullName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { phone: { $regex: search, $options: 'i' } },
      { candidateCode: { $regex: search, $options: 'i' } },
    ];
  }

  return filter;
};

export const listCandidates = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, sortBy = 'appliedAt', sortOrder = 'desc' } = req.query;
  const filter = await buildCandidateFilter(req);

  const allowedSort = ['appliedAt', 'fullName', 'stage', 'createdAt', 'candidateCode'];
  const sortField = allowedSort.includes(sortBy) ? sortBy : 'appliedAt';
  const sortDir = sortOrder === 'asc' ? 1 : -1;

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(200, Math.max(1, Number(limit)));
  const skip = (pageNum - 1) * limitNum;

  const scopeFilter = filter._id ? { _id: filter._id } : {};

  const [candidates, total, activeCount, archivedCount] = await Promise.all([
    Candidate.find(filter)
      .populate('departmentId', 'name code')
      .populate('jobId', 'title employmentType')
      .populate('assignedRecruiterId', 'name email')
      .sort({ [sortField]: sortDir })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Candidate.countDocuments(filter),
    Candidate.countDocuments({ ...scopeFilter, isArchived: false }),
    Candidate.countDocuments({ ...scopeFilter, isArchived: true }),
  ]);

  const candidateIds = candidates.map((c) => c._id);
  const [
    internshipCandIds,
    employeeCandIds,
    onboardingCandIds,
    interviewCandIds,
    feedbackCandIds,
  ] = candidateIds.length
    ? await Promise.all([
        Internship.distinct('candidateId', { candidateId: { $in: candidateIds } }),
        Employee.distinct('candidateId', { candidateId: { $in: candidateIds } }),
        Onboarding.distinct('candidateId', { candidateId: { $in: candidateIds } }),
        Interview.distinct('candidateId', { candidateId: { $in: candidateIds } }),
        Feedback.distinct('candidateId', { candidateId: { $in: candidateIds } }),
      ])
    : [[], [], [], [], []];

  const protectedHistorySet = new Set([
    ...internshipCandIds.map(String),
    ...employeeCandIds.map(String),
    ...onboardingCandIds.map(String),
  ]);
  const interviewHistorySet = new Set([
    ...interviewCandIds.map(String),
    ...feedbackCandIds.map(String),
  ]);

  const enrichedCandidates = candidates.map((c) => {
    const cid = String(c._id);
    const hasProtectedHistory = protectedHistorySet.has(cid);
    const hasInterviewHistory = interviewHistorySet.has(cid);
    return {
      ...c,
      hasProtectedHistory,
      hasInterviewHistory,
      canPermanentlyDelete: !hasProtectedHistory && !hasInterviewHistory,
    };
  });

  return sendSuccess(res, {
    data: enrichedCandidates,
    meta: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      counts: {
        active: activeCount,
        archived: archivedCount,
      },
    },
  });
});

export const getCandidate = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (req.user.role === 'interviewer') {
    const hasAccess = await Interview.exists({
      candidateId: id,
      interviewerId: req.user._id,
    });
    if (!hasAccess) {
      throw new AppError('You are not assigned to this candidate', 403);
    }
  }

  const candidate = await Candidate.findById(id)
    .populate('departmentId', 'name code')
    .populate('jobId', 'title employmentType location')
    .populate('assignedRecruiterId', 'name email')
    .lean();

  if (!candidate) {
    throw new AppError('Candidate not found', 404);
  }

  const interviewFilter = { candidateId: id };
  if (req.user.role === 'interviewer') {
    interviewFilter.interviewerId = req.user._id;
  }

  const [interviews, feedbacks, internships, employee, activities, otherApplications] = await Promise.all([
    Interview.find(interviewFilter)
      .populate('interviewerId', 'name email')
      .populate('jobId', 'title')
      .sort({ scheduledAt: -1 })
      .lean(),
    Feedback.find(
      req.user.role === 'interviewer'
        ? { candidateId: id, interviewerId: req.user._id }
        : { candidateId: id }
    )
      .populate('interviewerId', 'name email')
      .sort({ submittedAt: -1 })
      .lean(),
    req.user.role === 'interviewer'
      ? Promise.resolve([])
      : Internship.find({ candidateId: id })
          .populate('departmentId', 'name code')
          .populate('positionId', 'title')
          .populate('mentorId', 'name')
          .sort({ createdAt: -1 })
          .lean(),
    req.user.role === 'interviewer'
      ? Promise.resolve(null)
      : Employee.findOne({ candidateId: id })
          .populate('departmentId', 'name code')
          .lean(),
    req.user.role === 'interviewer'
      ? Promise.resolve([])
      : ActivityLog.find({ entityType: 'Candidate', entityId: id })
          .sort({ createdAt: -1 })
          .limit(30)
          .lean(),
    req.user.role === 'interviewer'
      ? Promise.resolve([])
      : Candidate.find({
          email: candidate.email,
          _id: { $ne: id },
          isArchived: false,
        })
          .populate('jobId', 'title employmentType')
          .populate('departmentId', 'name code')
          .select('candidateCode jobId departmentId stage source appliedAt')
          .sort({ appliedAt: -1 })
          .lean(),
  ]);

  return sendSuccess(res, {
    data: {
      candidate,
      interviews,
      feedbacks,
      internships,
      employee,
      activities,
      otherApplications,
    },
  });
});

export const createCandidate = asyncHandler(async (req, res) => {
  const { sendWelcomeEmail, ...payload } = req.body;

  const duplicate = await Candidate.findOne({
    email: payload.email,
    jobId: payload.jobId,
    isArchived: false,
  });
  if (duplicate) {
    throw new AppError(
      'A candidate with this email has already applied for this job position',
      409
    );
  }

  let resumeInfo = null;
  if (req.file) {
    resumeInfo = await uploadResumeFile(req.file);
  }

  const candidateCode = await getNextCode('CAN', 'candidate_code');

  const candidate = await Candidate.create({
    ...payload,
    source: 'manual',
    candidateCode,
    assignedRecruiterId: payload.assignedRecruiterId || req.user._id,
    appliedAt: payload.appliedAt ? new Date(payload.appliedAt) : new Date(),
    ...(resumeInfo && {
      resumeUrl: resumeInfo.url,
      resumePublicId: resumeInfo.publicId,
      resumeOriginalName: resumeInfo.originalName,
    }),
  });

  await recordActivity({
    actor: req.user,
    action: 'CANDIDATE_CREATED',
    entityType: 'Candidate',
    entityId: candidate._id,
    newValue: {
      candidateCode: candidate.candidateCode,
      fullName: candidate.fullName,
      stage: candidate.stage,
    },
  });

  const populated = await Candidate.findById(candidate._id)
    .populate('departmentId', 'name code')
    .populate('jobId', 'title employmentType')
    .populate('assignedRecruiterId', 'name email')
    .lean();

  let emailNotification = { sent: false, skipped: true, reason: 'NOT_REQUESTED' };
  if (sendWelcomeEmail) {
    const welcome = buildCandidateWelcomeEmail({
      candidateName: populated.fullName,
      jobTitle: populated.jobId?.title || 'Open Position',
      departmentName: populated.departmentId?.name || '',
    });
    emailNotification = await sendEmail({
      to: populated.email,
      ...welcome,
      eventType: 'CANDIDATE_WELCOME',
      entityType: 'Candidate',
      entityId: populated._id,
      dedupeKey: `candidate_welcome:${populated._id}`,
    });
  }

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Candidate added successfully',
    data: { ...populated, emailNotification },
  });
});

export const updateCandidate = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await Candidate.findById(id);
  if (!existing) {
    throw new AppError('Candidate not found', 404);
  }

  const updates = { ...req.body };
  delete updates.source; // Preserve original application source
  delete updates.emailVerified;
  delete updates.emailVerifiedAt;
  delete updates.emailVerificationStatus;
  if (updates.email && updates.email !== existing.email) {
    updates.emailVerified = false;
    updates.emailVerifiedAt = null;
    updates.emailVerificationStatus = 'Not Verified';
  }
  if (updates.assignedRecruiterId === '') updates.assignedRecruiterId = null;

  if (req.file) {
    if (existing.resumePublicId) {
      await deleteResumeFile(existing.resumePublicId);
    }
    const resumeInfo = await uploadResumeFile(req.file);
    updates.resumeUrl = resumeInfo.url;
    updates.resumePublicId = resumeInfo.publicId;
    updates.resumeOriginalName = resumeInfo.originalName;
  }

  const updated = await Candidate.findByIdAndUpdate(id, updates, { new: true })
    .populate('departmentId', 'name code')
    .populate('jobId', 'title employmentType')
    .populate('assignedRecruiterId', 'name email')
    .lean();

  await recordActivity({
    actor: req.user,
    action: 'CANDIDATE_UPDATED',
    entityType: 'Candidate',
    entityId: updated._id,
    oldValue: { fullName: existing.fullName, stage: existing.stage },
    newValue: { fullName: updated.fullName, stage: updated.stage },
  });

  return sendSuccess(res, {
    message: 'Candidate updated successfully',
    data: updated,
  });
});

export const updateCandidateStage = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { stage, notes } = req.body;

  const existing = await Candidate.findById(id);
  if (!existing) {
    throw new AppError('Candidate not found', 404);
  }

  if (!CANDIDATE_STAGES.includes(stage)) {
    throw new AppError('Invalid recruitment stage', 400);
  }

  const oldStage = existing.stage;
  existing.stage = stage;
  if (notes) {
    existing.notes = existing.notes ? `${existing.notes}\n[${stage}] ${notes}` : `[${stage}] ${notes}`;
  }
  await existing.save();

  await recordActivity({
    actor: req.user,
    action: 'CANDIDATE_STAGE_CHANGED',
    entityType: 'Candidate',
    entityId: existing._id,
    oldValue: { stage: oldStage },
    newValue: { stage },
    metadata: { fullName: existing.fullName, notes },
  });

  // Dispatch status email asynchronously so UI responds immediately
  if (stage !== oldStage && ['Screening', 'Offer', 'Hired', 'Rejected'].includes(stage)) {
    void (async () => {
      try {
        const populatedCand = await Candidate.findById(existing._id)
          .populate('jobId', 'title')
          .populate('departmentId', 'name')
          .lean();
        const statusEmail = buildCandidateStatusEmail({
          candidateName: existing.fullName,
          jobTitle: populatedCand?.jobId?.title || 'Applied Position',
          departmentName: populatedCand?.departmentId?.name || '',
          stage,
        });
        if (statusEmail) {
          await sendEmail({
            to: existing.email,
            ...statusEmail,
            eventType: `CANDIDATE_STATUS_${stage.toUpperCase()}`,
            entityType: 'Candidate',
            entityId: existing._id,
            dedupeKey: `candidate_status:${existing._id}:${stage}`,
          });
        }
      } catch (err) {
        console.error('Background status email error:', err.message);
      }
    })();
  }

  return sendSuccess(res, {
    message: `Candidate moved to ${stage}`,
    data: existing,
  });
});

export const archiveOrDeleteCandidate = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { permanent } = req.query;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid candidate ID', 400);
  }

  if (permanent === 'true') {
    const deletedCandidate = await withSchedulingLocks([`candidate:${id}`], async () => {
      const existing = await Candidate.findById(id);
      if (!existing) {
        throw new AppError('Candidate not found', 404);
      }

      const [hasInternships, hasEmployees, hasOnboardings, hasInterviews, hasFeedbacks] =
        await Promise.all([
          Internship.exists({ candidateId: id }),
          Employee.exists({ candidateId: id }),
          Onboarding.exists({ candidateId: id }),
          Interview.exists({ candidateId: id }),
          Feedback.exists({ candidateId: id }),
        ]);

      if (hasInternships || hasEmployees || hasOnboardings) {
        throw new AppError(
          'This candidate has internship or employee history and cannot be permanently deleted. You can archive or unarchive this candidate instead.',
          400
        );
      }

      if (hasInterviews || hasFeedbacks) {
        throw new AppError(
          'This candidate has interview or feedback history and cannot be permanently deleted to preserve historical records. You can archive or unarchive this candidate instead.',
          400
        );
      }

      if (existing.resumePublicId) {
        await deleteResumeFile(existing.resumePublicId);
      }
      await Candidate.findByIdAndDelete(id);
      return existing;
    });

    await recordActivity({
      actor: req.user,
      action: 'CANDIDATE_DELETED',
      entityType: 'Candidate',
      entityId: id,
      oldValue: {
        fullName: deletedCandidate.fullName,
        candidateCode: deletedCandidate.candidateCode,
      },
    });
    return sendSuccess(res, { message: 'Candidate deleted permanently' });
  }

  const existing = await Candidate.findById(id);
  if (!existing) {
    throw new AppError('Candidate not found', 404);
  }

  if (existing.isArchived) {
    const activeDuplicate = await Candidate.findOne({
      _id: { $ne: existing._id },
      email: existing.email,
      jobId: existing.jobId,
      isArchived: false,
    })
      .select('candidateCode')
      .lean();
    if (activeDuplicate) {
      throw new AppError(
        `An active candidate (${activeDuplicate.candidateCode}) with this email and job position already exists. Cannot restore duplicate.`,
        409
      );
    }
  }

  existing.isArchived = !existing.isArchived;
  await existing.save();

  await recordActivity({
    actor: req.user,
    action: existing.isArchived ? 'CANDIDATE_ARCHIVED' : 'CANDIDATE_RESTORED',
    entityType: 'Candidate',
    entityId: existing._id,
  });

  return sendSuccess(res, {
    message: existing.isArchived ? 'Candidate archived' : 'Candidate restored',
    data: existing,
  });
});

export const restoreCandidate = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid candidate ID', 400);
  }
  const existing = await Candidate.findById(id);
  if (!existing) {
    throw new AppError('Candidate not found', 404);
  }
  if (!existing.isArchived) {
    return sendSuccess(res, {
      message: 'Candidate is already active',
      data: existing,
    });
  }

  const activeDuplicate = await Candidate.findOne({
    _id: { $ne: existing._id },
    email: existing.email,
    jobId: existing.jobId,
    isArchived: false,
  })
    .select('candidateCode')
    .lean();

  if (activeDuplicate) {
    throw new AppError(
      `An active candidate (${activeDuplicate.candidateCode}) with this email and job position already exists. Cannot restore duplicate.`,
      409
    );
  }

  existing.isArchived = false;
  await existing.save();

  await recordActivity({
    actor: req.user,
    action: 'CANDIDATE_RESTORED',
    entityType: 'Candidate',
    entityId: existing._id,
  });

  return sendSuccess(res, {
    message: 'Candidate restored to Active Candidates',
    data: existing,
  });
});

export const serveResumeFile = asyncHandler(async (req, res) => {
  const { fileName } = req.params;

  // Verify user has permission to access this resume
  const candidate = await Candidate.findOne({ resumePublicId: fileName }).lean();
  if (!candidate) {
    throw new AppError('Resume not found', 404);
  }

  if (req.user.role === 'interviewer') {
    const hasAccess = await Interview.exists({
      candidateId: candidate._id,
      interviewerId: req.user._id,
    });
    if (!hasAccess) {
      throw new AppError('You do not have permission to view this resume', 403);
    }
  }

  const filePath = getLocalResumePath(fileName);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Resume file missing on disk', 404);
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${candidate.resumeOriginalName || 'resume.pdf'}"`
  );
  return fs.createReadStream(filePath).pipe(res);
});

export const getCandidateResume = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const candidate = await Candidate.findById(id).lean();
  if (!candidate || !candidate.resumeUrl) {
    throw new AppError('Resume not found', 404);
  }

  if (req.user.role === 'interviewer') {
    const hasAccess = await Interview.exists({
      candidateId: candidate._id,
      interviewerId: req.user._id,
    });
    if (!hasAccess) {
      throw new AppError('You do not have permission to view this resume', 403);
    }
  }

  const safeFilename = (candidate.resumeOriginalName || 'resume.pdf').replace(/"/g, '');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);

  if (candidate.resumeUrl.startsWith('http')) {
    const buffer = await fetchCloudinaryResumeBuffer(
      candidate.resumePublicId,
      candidate.resumeUrl
    );
    if (!buffer) {
      throw new AppError('Unable to retrieve resume from cloud storage', 502);
    }
    return res.send(buffer);
  }

  const filePath = getLocalResumePath(candidate.resumePublicId);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Resume file missing on disk', 404);
  }
  return fs.createReadStream(filePath).pipe(res);
});

export const exportCandidatesCsv = asyncHandler(async (req, res) => {
  const filter = await buildCandidateFilter(req);
  const candidates = await Candidate.find(filter)
    .populate('departmentId', 'name')
    .populate('jobId', 'title')
    .populate('assignedRecruiterId', 'name')
    .sort({ appliedAt: -1 })
    .lean();

  const escapeCsv = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'Candidate ID',
    'Full Name',
    'Email',
    'Phone',
    'Department',
    'Applied Position',
    'Stage',
    'Experience Level',
    'Assigned Recruiter',
    'Applied Date',
  ];

  const rows = candidates.map((c) => [
    c.candidateCode,
    c.fullName,
    c.email,
    c.phone,
    c.departmentId?.name || '',
    c.jobId?.title || '',
    c.stage,
    c.experienceLevel,
    c.assignedRecruiterId?.name || '',
    c.appliedAt ? new Date(c.appliedAt).toISOString().split('T')[0] : '',
  ]);

  const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="hireflow-candidates.csv"');
  return res.status(200).send(csv);
});
