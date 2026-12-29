import mongoose from 'mongoose';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Internship } from '../models/Internship.js';
import { InternshipPosition } from '../models/InternshipPosition.js';
import { Candidate } from '../models/Candidate.js';
import { Employee } from '../models/Employee.js';
import { User } from '../models/User.js';
import { LoginOtp } from '../models/LoginOtp.js';
import { Onboarding, DEFAULT_ONBOARDING_CHECKLIST } from '../models/Onboarding.js';
import { getNextCode } from '../models/Counter.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';
import { createNotification, notifyRoles } from '../services/notificationService.js';
import { getUserRoles } from '../middleware/auth.js';
import {
  sendEmail,
  buildInternshipAssignedEmail,
  buildInternshipUpdateEmail,
  buildFullTimeOfferEmail,
  buildMentorAssignmentEmail,
  buildInternAccountCredentialsEmail,
  buildRoleUpdatedEmail,
} from '../services/emailService.js';

const ensureMentorPortalAccess = async ({
  mentorId,
  roleToGrant = null,
  actor,
}) => {
  if (!mentorId) {
    return { accessGranted: false, alreadyHadAccess: false, emailSent: false, roles: [] };
  }
  const mentorUser = await User.findById(mentorId);
  if (!mentorUser) {
    return { accessGranted: false, alreadyHadAccess: false, emailSent: false, roles: [] };
  }
  const currentRoles = getUserRoles(mentorUser);
  const hasMentor = currentRoles.includes('mentor');
  const hasGuide = currentRoles.includes('guide');

  // If user already has Mentor or Guide panel access, reuse their existing account untouched
  if (hasMentor || hasGuide) {
    if (!roleToGrant || currentRoles.includes(roleToGrant)) {
      return {
        accessGranted: false,
        alreadyHadAccess: true,
        emailSent: false,
        roles: currentRoles,
        existingPortalRole: hasGuide && !hasMentor ? 'guide' : 'mentor',
        email: mentorUser.email,
      };
    }
  }

  const targetRole = roleToGrant === 'guide' ? 'guide' : 'mentor';
  if (currentRoles.includes(targetRole)) {
    return {
      accessGranted: false,
      alreadyHadAccess: true,
      emailSent: false,
      roles: currentRoles,
      email: mentorUser.email,
    };
  }

  // Upgrade existing account in place without duplicating User or touching existing password
  const updatedRoles = Array.from(new Set([...currentRoles, targetRole]));
  mentorUser.roles = updatedRoles;
  await mentorUser.save();

  const baseUrl = env.clientUrl.split(',')[0].trim().replace(/\/$/, '');
  const portalUrl = `${baseUrl}/intern-management/login/${targetRole}`;
  const emailPayload = buildRoleUpdatedEmail({
    name: mentorUser.name,
    email: mentorUser.email,
    addedRole: targetRole,
    allRoles: updatedRoles,
    portalUrl,
  });

  const emailRes = await sendEmail({
    to: mentorUser.email,
    ...emailPayload,
    eventType: 'USER_ROLE_UPGRADED',
    entityType: 'User',
    entityId: mentorUser._id,
  });

  await recordActivity({
    actor,
    action: 'USER_ROLE_GRANTED',
    entityType: 'User',
    entityId: mentorUser._id,
    oldValue: { roles: currentRoles },
    newValue: { roles: updatedRoles, addedRole: targetRole },
  });

  return {
    accessGranted: true,
    alreadyHadAccess: false,
    emailSent: Boolean(emailRes.sent),
    emailError: emailRes.sent ? '' : emailRes.reason || 'Email delivery failed',
    roles: updatedRoles,
    addedRole: targetRole,
    email: mentorUser.email,
  };
};

const TEMP_PASSWORD_EXPIRY_HOURS = 48;

const generateSecureTempPassword = (length = 12) => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;
  const chars = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)],
  ];
  while (chars.length < length) {
    chars.push(all[crypto.randomInt(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

const getInternPortalLoginUrl = () => {
  const baseUrl = env.clientUrl.split(',')[0].trim().replace(/\/$/, '');
  return `${baseUrl}/intern-management/login/intern`;
};

const sendInternCredentialsNotification = async ({
  internship,
  internName,
  email,
  temporaryPassword,
  mentorName,
  positionTitle,
  departmentName,
  isResend = false,
}) => {
  const emailPayload = buildInternAccountCredentialsEmail({
    internName,
    email,
    temporaryPassword,
    tempPasswordExpiresHours: TEMP_PASSWORD_EXPIRY_HOURS,
    mentorName,
    positionTitle,
    departmentName,
    loginUrl: getInternPortalLoginUrl(),
    isResend,
  });

  const emailResult = await sendEmail({
    to: email,
    ...emailPayload,
    eventType: isResend ? 'INTERN_CREDENTIALS_RESENT' : 'INTERN_ACCOUNT_CREATED',
    entityType: 'Internship',
    entityId: internship._id,
  });

  if (emailResult.sent) {
    internship.credentialsEmailStatus = 'sent';
    internship.credentialsEmailSentAt = new Date();
    internship.credentialsEmailError = '';
  } else {
    internship.credentialsEmailStatus = 'failed';
    internship.credentialsEmailError = emailResult.reason || 'Email delivery failed';
  }
  await internship.save();

  return emailResult;
};

const resolveLinkedInternUser = async (internship) => {
  if (internship.internUserId) {
    const linked = await User.findById(internship.internUserId);
    if (linked) return linked;
  }
  const cand = internship.candidateId?.email
    ? internship.candidateId
    : await Candidate.findById(internship.candidateId).select('email').lean();
  if (cand?.email) {
    const byEmail = await User.findOne({ email: cand.email.toLowerCase(), role: 'intern' });
    if (byEmail) {
      if (!internship.internUserId) {
        await Internship.updateOne({ _id: internship._id }, { $set: { internUserId: byEmail._id } });
      }
      return byEmail;
    }
  }
  return null;
};

const deactivateLinkedInternUser = async (internship) => {
  const user = await resolveLinkedInternUser(internship);
  if (!user || user.role !== 'intern') {
    return { userDeactivated: false, internUserId: user?._id || null };
  }

  const hasOtherActiveInternship = await Internship.exists({
    _id: { $ne: internship._id },
    internUserId: user._id,
    status: { $in: ['Upcoming', 'Active', 'On Leave'] },
  });

  if (hasOtherActiveInternship) {
    return { userDeactivated: false, internUserId: user._id };
  }

  let changed = false;
  if (user.isActive) {
    user.isActive = false;
    await user.save();
    changed = true;
  }

  await LoginOtp.updateMany(
    { userId: user._id, consumed: false },
    { $set: { consumed: true } }
  );

  return { userDeactivated: changed, internUserId: user._id };
};

export const listInternshipPositions = asyncHandler(async (req, res) => {
  const { departmentId, isActive } = req.query;
  const filter = {};
  if (departmentId) filter.departmentId = departmentId;
  if (isActive !== undefined && isActive !== '') filter.isActive = isActive === 'true';

  const positions = await InternshipPosition.find(filter)
    .populate('departmentId', 'name code')
    .sort({ title: 1 })
    .lean();

  return sendSuccess(res, { data: positions });
});

export const createInternshipPosition = asyncHandler(async (req, res) => {
  const position = await InternshipPosition.create(req.body);
  const populated = await InternshipPosition.findById(position._id)
    .populate('departmentId', 'name code')
    .lean();

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Internship position created',
    data: populated,
  });
});

export const updateInternshipPosition = asyncHandler(async (req, res) => {
  const updated = await InternshipPosition.findByIdAndUpdate(req.params.id, req.body, { new: true })
    .populate('departmentId', 'name code')
    .lean();

  if (!updated) throw new AppError('Internship position not found', 404);
  return sendSuccess(res, { message: 'Internship position updated', data: updated });
});

export const listInternships = asyncHandler(async (req, res) => {
  const {
    departmentId,
    positionId,
    mentorId,
    status,
    dateFrom,
    dateTo,
    search,
    page = 1,
    limit = 20,
  } = req.query;

  const filter = {};
  if (departmentId) filter.departmentId = departmentId;
  if (positionId) filter.positionId = positionId;
  if (mentorId) filter.mentorId = mentorId;
  if (status) {
    filter.status = status;
  } else {
    filter.status = { $ne: 'Discontinued' };
  }

  if (dateFrom || dateTo) {
    filter.startDate = {};
    if (dateFrom) filter.startDate.$gte = new Date(dateFrom);
    if (dateTo) filter.startDate.$lte = new Date(dateTo);
  }

  if (search) {
    const matchedCandidates = await Candidate.find({
      $or: [
        { fullName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ],
    })
      .select('_id')
      .lean();
    filter.$or = [
      { internshipCode: { $regex: search, $options: 'i' } },
      { candidateId: { $in: matchedCandidates.map((c) => c._id) } },
    ];
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));
  const skip = (pageNum - 1) * limitNum;

  const [internships, total, counts] = await Promise.all([
    Internship.find(filter)
      .populate('candidateId', 'candidateCode fullName email phone')
      .populate('departmentId', 'name code')
      .populate('positionId', 'title')
      .populate('mentorId', 'name email')
      .populate(
        'internUserId',
        'name email role isActive accountStatus mustChangePassword tempPasswordExpiresAt passwordChangedAt lastLoginAt'
      )
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Internship.countDocuments(filter),
    Internship.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const pendingCompletionReviews = await Internship.countDocuments({
    status: 'Active',
    endDate: { $lte: in7Days },
    'completionReview.approved': false,
  });

  const summary = {
    total: counts
      .filter((c) => c._id !== 'Discontinued')
      .reduce((acc, c) => acc + c.count, 0),
    Active: 0,
    Upcoming: 0,
    Completed: 0,
    Terminated: 0,
    Discontinued: 0,
    pendingCompletionReviews,
  };
  counts.forEach((c) => {
    summary[c._id] = c.count;
  });

  return sendSuccess(res, {
    data: internships,
    meta: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      summary,
    },
  });
});

export const getInternship = asyncHandler(async (req, res) => {
  const internship = await Internship.findById(req.params.id)
    .populate('candidateId')
    .populate('departmentId', 'name code')
    .populate('positionId', 'title description')
    .populate('mentorId', 'name email designation')
    .populate(
      'internUserId',
      'name email role isActive accountStatus mustChangePassword tempPasswordExpiresAt passwordChangedAt lastLoginAt'
    )
    .populate('progressNotes.addedBy', 'name')
    .populate('performanceReviews.reviewedBy', 'name')
    .populate('completionReview.approvedBy', 'name')
    .lean();

  if (!internship) throw new AppError('Internship record not found', 404);

  const employee = await Employee.findOne({ internshipId: internship._id })
    .populate('departmentId', 'name code')
    .lean();

  return sendSuccess(res, { data: { internship, employee } });
});

export const createInternship = asyncHandler(async (req, res) => {
  const {
    candidateId,
    departmentId,
    positionId,
    mentorId,
    startDate,
    endDate,
    duration,
    stipend,
    workMode,
    status,
    notes,
    createInternAccount = true,
    enableMentorAccess = true,
    mentorPortalRole = null,
    temporaryPassword = '',
  } = req.body;

  const candidate = await Candidate.findById(candidateId);
  if (!candidate) throw new AppError('Candidate not found', 404);

  const existingActiveInternship = await Internship.findOne({
    candidateId,
    status: { $in: ['Upcoming', 'Active', 'On Leave'] },
  }).lean();
  if (existingActiveInternship) {
    throw new AppError(
      `This candidate already has an active internship profile (${existingActiveInternship.internshipCode}).`,
      409
    );
  }

  // Always use the candidate's existing registered email address
  const candidateEmail = String(candidate.email || '').trim().toLowerCase();
  if (!candidateEmail) {
    throw new AppError('Selected candidate does not have a valid registered email address.', 400);
  }

  // Link or create User account for the intern without duplicating User records
  let internUserId = null;
  let newTempPassword = null;
  let accountCreatedNow = false;

  const existingUser = await User.findOne({ email: candidateEmail });
  if (createInternAccount !== false) {
    if (existingUser) {
      if (existingUser.role !== 'intern') {
        throw new AppError(
          'A staff account already exists with this email address. Cannot create a duplicate intern login.',
          409
        );
      }
      if (!existingUser.isActive) {
        existingUser.isActive = true;
        existingUser.accountStatus = existingUser.mustChangePassword
          ? 'PASSWORD_CHANGE_REQUIRED'
          : 'ACTIVE';
      }
      if (!existingUser.candidateId) {
        existingUser.candidateId = candidate._id;
      }
      await existingUser.save();
      internUserId = existingUser._id;
    } else {
      newTempPassword =
        temporaryPassword && temporaryPassword.trim().length >= 8
          ? temporaryPassword.trim()
          : generateSecureTempPassword(12);
      const passwordHash = await bcrypt.hash(newTempPassword, 10);
      const expiresAt = new Date(Date.now() + TEMP_PASSWORD_EXPIRY_HOURS * 60 * 60 * 1000);
      const createdUser = await User.create({
        name: candidate.fullName,
        email: candidateEmail,
        passwordHash,
        role: 'intern',
        departmentId,
        designation: 'Intern',
        isActive: true,
        accountStatus: 'PASSWORD_CHANGE_REQUIRED',
        mustChangePassword: true,
        tempPasswordExpiresAt: expiresAt,
        candidateId: candidate._id,
      });
      internUserId = createdUser._id;
      accountCreatedNow = true;
    }
  } else if (existingUser && existingUser.role === 'intern') {
    internUserId = existingUser._id;
  }

  const internshipCode = await getNextCode('INT', 'internship_code');

  const internship = await Internship.create({
    internshipCode,
    candidateId,
    departmentId,
    positionId,
    mentorId: mentorId || null,
    internUserId,
    accountCreatedAt: accountCreatedNow ? new Date() : internUserId ? new Date() : null,
    credentialsEmailStatus: 'not_sent',
    startDate: new Date(startDate),
    endDate: new Date(endDate),
    duration,
    stipend: stipend ?? null,
    workMode,
    status,
    notes,
  });

  if (candidate.stage !== 'Hired') {
    candidate.stage = 'Hired';
    await candidate.save();
  }

  await recordActivity({
    actor: req.user,
    action: 'INTERNSHIP_CREATED',
    entityType: 'Internship',
    entityId: internship._id,
    newValue: {
      internshipCode: internship.internshipCode,
      candidate: candidate.fullName,
      email: candidateEmail,
      accountCreated: accountCreatedNow,
      status: internship.status,
    },
  });

  const populated = await Internship.findById(internship._id)
    .populate('candidateId', 'candidateCode fullName email')
    .populate('departmentId', 'name code')
    .populate('positionId', 'title')
    .populate('mentorId', 'name email')
    .populate(
      'internUserId',
      'name email role isActive accountStatus mustChangePassword tempPasswordExpiresAt passwordChangedAt lastLoginAt'
    )
    .lean();

  let credentialsEmailResult = null;
  if (accountCreatedNow && newTempPassword) {
    credentialsEmailResult = await sendInternCredentialsNotification({
      internship,
      internName: candidate.fullName,
      email: candidateEmail,
      temporaryPassword: newTempPassword,
      mentorName: populated.mentorId?.name || '',
      positionTitle: populated.positionId?.title || 'Intern',
      departmentName: populated.departmentId?.name || '',
      isResend: false,
    });
    populated.credentialsEmailStatus = internship.credentialsEmailStatus;
    populated.credentialsEmailSentAt = internship.credentialsEmailSentAt;
    populated.credentialsEmailError = internship.credentialsEmailError;
  } else {
    const candEmail = buildInternshipAssignedEmail({
      recipientName: populated.candidateId?.fullName || candidate.fullName,
      isCandidate: true,
      candidateName: populated.candidateId?.fullName || candidate.fullName,
      departmentName: populated.departmentId?.name || '',
      roleTitle: populated.positionId?.title || 'Intern',
      startDate: populated.startDate,
      endDate: populated.endDate,
      duration: populated.duration,
      stipend: populated.stipend,
      workMode: populated.workMode,
    });

    await sendEmail({
      to: populated.candidateId?.email,
      ...candEmail,
      eventType: 'INTERNSHIP_ASSIGNED_CANDIDATE',
      entityType: 'Internship',
      entityId: populated._id,
      dedupeKey: `internship_assigned_cand:${populated._id}`,
    });
  }

  if (populated.mentorId?.email) {
    const mentorEmail = buildInternshipAssignedEmail({
      recipientName: populated.mentorId.name,
      isCandidate: false,
      candidateName: populated.candidateId?.fullName || candidate.fullName,
      departmentName: populated.departmentId?.name || '',
      roleTitle: populated.positionId?.title || 'Intern',
      startDate: populated.startDate,
      endDate: populated.endDate,
      duration: populated.duration,
      stipend: populated.stipend,
      workMode: populated.workMode,
    });
    await sendEmail({
      to: populated.mentorId.email,
      ...mentorEmail,
      eventType: 'INTERNSHIP_ASSIGNED_SUPERVISOR',
      entityType: 'Internship',
      entityId: populated._id,
      dedupeKey: `internship_assigned_mentor:${populated._id}`,
    });
  }

  let mentorAccessResult = null;
  if (mentorId && enableMentorAccess !== false) {
    mentorAccessResult = await ensureMentorPortalAccess({
      mentorId,
      roleToGrant: mentorPortalRole,
      actor: req.user,
    });
  }

  const emailFailed = credentialsEmailResult && !credentialsEmailResult.sent;
  const mentorNote = mentorAccessResult?.accessGranted
    ? mentorAccessResult.emailSent
      ? ` ${mentorAccessResult.addedRole === 'guide' ? 'Guide' : 'Mentor'} access enabled and notification sent.`
      : ` ${mentorAccessResult.addedRole === 'guide' ? 'Guide' : 'Mentor'} access enabled (email delivery failed).`
    : '';

  return sendSuccess(res, {
    statusCode: 201,
    message:
      (accountCreatedNow
        ? emailFailed
          ? 'Intern account created, but sending login credentials email failed. You can retry from Manage Intern.'
          : 'Intern account created and login credentials sent to registered email.'
        : 'Internship created successfully') + mentorNote,
    data: populated,
    meta: {
      accountCreated: accountCreatedNow,
      credentialsEmailStatus: populated.credentialsEmailStatus,
      credentialsEmailError: populated.credentialsEmailError || '',
      mentorAccess: mentorAccessResult,
    },
  });
});

export const updateInternship = asyncHandler(async (req, res) => {
  const existing = await Internship.findById(req.params.id);
  if (!existing) throw new AppError('Internship record not found', 404);

  const updates = { ...req.body };
  if (updates.mentorId === '') updates.mentorId = null;
  if (updates.startDate) updates.startDate = new Date(updates.startDate);
  if (updates.endDate) updates.endDate = new Date(updates.endDate);

  const updated = await Internship.findByIdAndUpdate(req.params.id, updates, { new: true })
    .populate('candidateId', 'candidateCode fullName email')
    .populate('departmentId', 'name code')
    .populate('positionId', 'title')
    .populate('mentorId', 'name email')
    .lean();

  if (['Terminated', 'Discontinued'].includes(updated.status)) {
    await deactivateLinkedInternUser(updated);
  } else if (['Active', 'Upcoming'].includes(updated.status) && updated.internUserId) {
    await User.updateOne(
      { _id: updated.internUserId, role: 'intern', isActive: false },
      { $set: { isActive: true } }
    );
  }

  const oldMentor = existing.mentorId ? String(existing.mentorId) : '';
  const newMentor = updated.mentorId?._id ? String(updated.mentorId._id) : '';
  if (newMentor && newMentor !== oldMentor && updated.mentorId?.email) {
    if (req.body.enableMentorAccess !== false) {
      await ensureMentorPortalAccess({
        mentorId: newMentor,
        roleToGrant: req.body.mentorPortalRole || 'mentor',
        actor: req.user,
      });
    }
    const baseUrl = env.clientUrl.split(',')[0].trim().replace(/\/$/, '');
    const emailPayload = buildMentorAssignmentEmail({
      mentorName: updated.mentorId.name,
      internName: updated.candidateId?.fullName || 'Intern',
      internEmail: updated.candidateId?.email || '',
      departmentName: updated.departmentId?.name || '—',
      designation: updated.positionId?.title || 'Intern',
      startDate: updated.startDate,
      endDate: updated.endDate,
      duration: updated.duration,
      workMode: updated.workMode,
      dashboardUrl: `${baseUrl}/mentor`,
    });
    sendEmail({
      to: updated.mentorId.email,
      ...emailPayload,
      eventType: 'MENTOR_ASSIGNED',
      entityType: 'Internship',
      entityId: updated._id,
    }).catch(() => {});

    await createNotification({
      recipientId: updated.mentorId._id,
      title: 'New Intern Assigned',
      message: `${updated.candidateId?.fullName || 'An intern'} has been assigned to you.`,
      type: 'internship',
      link: '/mentor/interns',
      relatedEntity: { entityType: 'Internship', entityId: updated._id },
    });
  }

  await recordActivity({
    actor: req.user,
    action: 'INTERNSHIP_UPDATED',
    entityType: 'Internship',
    entityId: updated._id,
    oldValue: { status: existing.status, endDate: existing.endDate },
    newValue: { status: updated.status, endDate: updated.endDate },
  });

  return sendSuccess(res, { message: 'Internship updated successfully', data: updated });
});

export const addInternshipProgressNote = asyncHandler(async (req, res) => {
  const { note } = req.body;
  if (!note || !note.trim()) throw new AppError('Note content is required', 400);

  const internship = await Internship.findByIdAndUpdate(
    req.params.id,
    { $push: { progressNotes: { note: note.trim(), addedBy: req.user._id, addedAt: new Date() } } },
    { new: true }
  ).populate('progressNotes.addedBy', 'name');

  if (!internship) throw new AppError('Internship not found', 404);

  return sendSuccess(res, { message: 'Progress note added', data: internship.progressNotes });
});

export const addInternshipReview = asyncHandler(async (req, res) => {
  const { rating, summary } = req.body;
  if (!rating || !summary) throw new AppError('Rating and summary are required', 400);

  const internship = await Internship.findByIdAndUpdate(
    req.params.id,
    {
      $push: {
        performanceReviews: {
          rating: Number(rating),
          summary: summary.trim(),
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
        },
      },
    },
    { new: true }
  ).populate('performanceReviews.reviewedBy', 'name');

  if (!internship) throw new AppError('Internship not found', 404);

  return sendSuccess(res, { message: 'Performance review added', data: internship.performanceReviews });
});

export const handleInternshipCompletion = asyncHandler(async (req, res) => {
  const { action, remarks, newEndDate, terminationReason } = req.body;
  const internship = await Internship.findById(req.params.id)
    .populate('candidateId', 'fullName email')
    .populate('departmentId', 'name')
    .populate('positionId', 'title')
    .populate('mentorId', 'name email');
  if (!internship) throw new AppError('Internship not found', 404);

  const oldStatus = internship.status;

  if (action === 'complete') {
    internship.status = 'Completed';
    internship.completionReview = {
      approved: true,
      approvedBy: req.user._id,
      approvedAt: new Date(),
      remarks,
      outcome: 'completed_no_conversion',
    };
  } else if (action === 'extend') {
    if (!newEndDate) throw new AppError('New end date is required to extend internship', 400);
    internship.endDate = new Date(newEndDate);
    internship.status = 'Active';
    internship.completionReview = {
      ...internship.completionReview,
      remarks,
      outcome: 'extend',
    };
  } else if (action === 'terminate') {
    if (!terminationReason) throw new AppError('Termination reason is required', 400);
    internship.status = 'Terminated';
    internship.completionReview = {
      approved: true,
      approvedBy: req.user._id,
      approvedAt: new Date(),
      remarks,
      outcome: 'terminated',
      terminationReason,
    };
  }

  await internship.save();

  if (action === 'terminate') {
    await deactivateLinkedInternUser(internship);
  }

  const actionMap = {
    complete: 'INTERNSHIP_COMPLETED',
    extend: 'INTERNSHIP_EXTENDED',
    terminate: 'INTERNSHIP_TERMINATED',
  };

  await recordActivity({
    actor: req.user,
    action: actionMap[action],
    entityType: 'Internship',
    entityId: internship._id,
    oldValue: { status: oldStatus },
    newValue: { status: internship.status, endDate: internship.endDate },
    metadata: { remarks, terminationReason },
  });

  const endTs = new Date(internship.endDate).getTime();
  const candUpdateEmail = buildInternshipUpdateEmail({
    recipientName: internship.candidateId?.fullName || 'Intern',
    isCandidate: true,
    candidateName: internship.candidateId?.fullName || 'Intern',
    departmentName: internship.departmentId?.name || '',
    roleTitle: internship.positionId?.title || 'Intern',
    action,
    endDate: internship.endDate,
    remarks,
  });
  void sendEmail({
    to: internship.candidateId?.email,
    ...candUpdateEmail,
    eventType: `INTERNSHIP_${action.toUpperCase()}_CANDIDATE`,
    entityType: 'Internship',
    entityId: internship._id,
    dedupeKey: `internship_${action}_cand:${internship._id}:${endTs}`,
  }).catch((err) => {
    console.error('Background internship update candidate email error:', err.message);
  });

  if (internship.mentorId?.email) {
    const mentorUpdateEmail = buildInternshipUpdateEmail({
      recipientName: internship.mentorId.name,
      isCandidate: false,
      candidateName: internship.candidateId?.fullName || 'Intern',
      departmentName: internship.departmentId?.name || '',
      roleTitle: internship.positionId?.title || 'Intern',
      action,
      endDate: internship.endDate,
      remarks,
      terminationReason,
    });
    void sendEmail({
      to: internship.mentorId.email,
      ...mentorUpdateEmail,
      eventType: `INTERNSHIP_${action.toUpperCase()}_SUPERVISOR`,
      entityType: 'Internship',
      entityId: internship._id,
      dedupeKey: `internship_${action}_mentor:${internship._id}:${endTs}`,
    }).catch((err) => {
      console.error('Background internship update mentor email error:', err.message);
    });
  }

  return sendSuccess(res, {
    message: `Internship ${action === 'complete' ? 'marked completed' : action === 'extend' ? 'extended' : 'terminated'}`,
    data: internship,
  });
});

export const removeInternship = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid internship ID', 400);
  }

  const internship = await Internship.findById(id).populate('candidateId', 'fullName email');
  if (!internship) {
    throw new AppError('Internship record not found', 404);
  }

  const oldStatus = internship.status;
  internship.status = 'Discontinued';
  internship.completionReview = {
    approved: true,
    approvedBy: req.user._id,
    approvedAt: new Date(),
    remarks: req.body?.reason || 'Removed from Intern Management',
    outcome: 'terminated',
    terminationReason: req.body?.reason || 'Removed from Intern Management',
  };
  await internship.save();

  const { userDeactivated, internUserId } = await deactivateLinkedInternUser(internship);

  await recordActivity({
    actor: req.user,
    action: 'INTERNSHIP_REMOVED',
    entityType: 'Internship',
    entityId: internship._id,
    oldValue: { status: oldStatus },
    newValue: {
      status: internship.status,
      internName: internship.candidateId?.fullName,
      internUserId,
      userDeactivated,
    },
  });

  return sendSuccess(res, {
    message: userDeactivated
      ? 'Intern removed and linked user account deactivated'
      : 'Intern removed from active internships',
    data: {
      internshipId: internship._id,
      status: internship.status,
      internUserId,
      userDeactivated,
    },
  });
});

export const convertInternToEmployee = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { departmentId, designation, employmentType, joiningDate, salary, reportingManagerId, offerStatus } = req.body;

  const internship = await Internship.findById(id).populate('candidateId');
  if (!internship) throw new AppError('Internship not found', 404);

  const existingEmp = await Employee.findOne({ internshipId: id });
  if (existingEmp) {
    throw new AppError('This internship has already been converted to an employee record', 409);
  }

  const candidate = internship.candidateId;
  const emailExists = await Employee.findOne({ email: candidate.email });
  if (emailExists) {
    throw new AppError('An employee with this candidate email already exists', 409);
  }

  const employeeCode = await getNextCode('EMP', 'employee_code');

  const createRecords = async (session = null) => {
    const empData = {
      employeeCode,
      candidateId: candidate._id,
      internshipId: internship._id,
      fullName: candidate.fullName,
      email: candidate.email,
      phone: candidate.phone,
      departmentId,
      designation,
      joiningDate: new Date(joiningDate),
      employmentType,
      salary: salary ?? null,
      reportingManagerId: reportingManagerId || null,
      offerStatus,
      status: 'Onboarding',
      convertedBy: req.user._id,
    };

    const [employee] = session
      ? await Employee.create([empData], { session })
      : [await Employee.create(empData)];

    const onboardingData = {
      employeeId: employee._id,
      candidateId: candidate._id,
      internshipId: internship._id,
      departmentId,
      designation,
      joiningDate: new Date(joiningDate),
      checklist: DEFAULT_ONBOARDING_CHECKLIST.map((item) => ({
        ...item,
        completed: false,
        waived: false,
      })),
      progress: 0,
      status: 'Pending',
    };

    const [onboarding] = session
      ? await Onboarding.create([onboardingData], { session })
      : [await Onboarding.create(onboardingData)];

    internship.status = 'Completed';
    internship.completionReview = {
      approved: true,
      approvedBy: req.user._id,
      approvedAt: new Date(),
      remarks: 'Converted to Employee',
      outcome: 'convert',
    };
    if (session) {
      await internship.save({ session });
    } else {
      await internship.save();
    }

    await recordActivity(
      {
        actor: req.user,
        action: 'EMPLOYEE_CONVERTED',
        entityType: 'Employee',
        entityId: employee._id,
        newValue: {
          employeeCode: employee.employeeCode,
          fullName: employee.fullName,
          designation: employee.designation,
          internshipId: internship._id,
        },
      },
      session
    );

    return { employee, onboarding };
  };

  let result;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      result = await createRecords(session);
    });
  } catch (err) {
    // Standalone MongoDB instances without replica set throw Transaction error code 20
    if (err.code === 20 || err.message?.includes('Transaction numbers are only allowed')) {
      result = await createRecords(null);
    } else {
      throw err;
    }
  } finally {
    await session.endSession();
  }

  await notifyRoles({
    roles: ['admin'],
    title: 'Intern Converted to Employee',
    message: `${candidate.fullName} has been converted to ${designation} (${employeeCode}). Onboarding checklist created.`,
    type: 'onboarding',
    relatedEntity: { entityType: 'Employee', entityId: result.employee._id },
  });

  const populatedEmp = await result.employee.populate('departmentId', 'name');
  const offerEmail = buildFullTimeOfferEmail({
    candidateName: candidate.fullName,
    designation,
    departmentName: populatedEmp.departmentId?.name || '',
    employmentType,
    salary,
    joiningDate,
  });
  await sendEmail({
    to: candidate.email,
    ...offerEmail,
    eventType: 'FULLTIME_OFFER',
    entityType: 'Employee',
    entityId: result.employee._id,
    dedupeKey: `fulltime_offer:${result.employee._id}`,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Intern converted to employee and onboarding initiated',
    data: result,
  });
});

export const createInternAccount = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid internship ID', 400);
  }

  const internship = await Internship.findById(id)
    .populate('candidateId', 'fullName email')
    .populate('departmentId', 'name')
    .populate('positionId', 'title')
    .populate('mentorId', 'name email');

  if (!internship) throw new AppError('Internship record not found', 404);

  const candidateEmail = String(internship.candidateId?.email || '').trim().toLowerCase();
  if (!candidateEmail) {
    throw new AppError('Candidate does not have a valid registered email address.', 400);
  }

  if (internship.internUserId) {
    const linkedUser = await User.findById(internship.internUserId);
    if (linkedUser) {
      throw new AppError(
        'An intern login account is already linked to this internship. Use Resend Credentials / Reset Password instead.',
        409
      );
    }
  }

  const existingUser = await User.findOne({ email: candidateEmail });
  if (existingUser) {
    throw new AppError(
      'An account with this candidate email already exists. Cannot create a duplicate account.',
      409
    );
  }

  const rawTempPassword = String(req.body?.temporaryPassword || '').trim();
  const tempPassword =
    rawTempPassword.length >= 8 ? rawTempPassword : generateSecureTempPassword(12);
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  const expiresAt = new Date(Date.now() + TEMP_PASSWORD_EXPIRY_HOURS * 60 * 60 * 1000);

  const createdUser = await User.create({
    name: internship.candidateId?.fullName || 'Intern',
    email: candidateEmail,
    passwordHash,
    role: 'intern',
    departmentId: internship.departmentId?._id || internship.departmentId,
    designation: 'Intern',
    isActive: true,
    accountStatus: 'PASSWORD_CHANGE_REQUIRED',
    mustChangePassword: true,
    tempPasswordExpiresAt: expiresAt,
    candidateId: internship.candidateId?._id || internship.candidateId,
  });

  internship.internUserId = createdUser._id;
  internship.accountCreatedAt = new Date();
  await internship.save();

  const emailResult = await sendInternCredentialsNotification({
    internship,
    internName: internship.candidateId?.fullName || 'Intern',
    email: candidateEmail,
    temporaryPassword: tempPassword,
    mentorName: internship.mentorId?.name || '',
    positionTitle: internship.positionId?.title || 'Intern',
    departmentName: internship.departmentId?.name || '',
    isResend: false,
  });

  await recordActivity({
    actor: req.user,
    action: 'INTERN_ACCOUNT_CREATED',
    entityType: 'Internship',
    entityId: internship._id,
    newValue: {
      internUserId: createdUser._id,
      email: candidateEmail,
      credentialsEmailStatus: internship.credentialsEmailStatus,
    },
  });

  const populated = await Internship.findById(internship._id)
    .populate('candidateId')
    .populate('departmentId', 'name code')
    .populate('positionId', 'title description')
    .populate('mentorId', 'name email designation')
    .populate(
      'internUserId',
      'name email role isActive accountStatus mustChangePassword tempPasswordExpiresAt passwordChangedAt lastLoginAt'
    )
    .lean();

  return sendSuccess(res, {
    statusCode: 201,
    message: emailResult.sent
      ? 'Intern account created and login credentials sent via email.'
      : 'Intern account created, but email delivery failed. Please retry sending credentials.',
    data: {
      internship: populated,
      credentialsEmailStatus: internship.credentialsEmailStatus,
      credentialsEmailError: internship.credentialsEmailError || '',
    },
  });
});

export const resendInternCredentials = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid internship ID', 400);
  }

  const internship = await Internship.findById(id)
    .populate('candidateId', 'fullName email')
    .populate('departmentId', 'name')
    .populate('positionId', 'title')
    .populate('mentorId', 'name email');

  if (!internship) throw new AppError('Internship record not found', 404);

  const user = await resolveLinkedInternUser(internship);
  if (!user || user.role !== 'intern') {
    throw new AppError('No intern login account exists for this internship yet. Create an account first.', 404);
  }

  const rawTempPassword = String(req.body?.temporaryPassword || '').trim();
  const tempPassword =
    rawTempPassword.length >= 8 ? rawTempPassword : generateSecureTempPassword(12);
  const expiresAt = new Date(Date.now() + TEMP_PASSWORD_EXPIRY_HOURS * 60 * 60 * 1000);

  user.passwordHash = await bcrypt.hash(tempPassword, 10);
  user.mustChangePassword = true;
  user.tempPasswordExpiresAt = expiresAt;
  user.accountStatus = 'PASSWORD_CHANGE_REQUIRED';
  user.isActive = true;
  await user.save();

  await LoginOtp.updateMany(
    { userId: user._id, consumed: false },
    { $set: { consumed: true } }
  );

  const emailResult = await sendInternCredentialsNotification({
    internship,
    internName: internship.candidateId?.fullName || user.name,
    email: user.email,
    temporaryPassword: tempPassword,
    mentorName: internship.mentorId?.name || '',
    positionTitle: internship.positionId?.title || 'Intern',
    departmentName: internship.departmentId?.name || '',
    isResend: true,
  });

  await recordActivity({
    actor: req.user,
    action: 'INTERN_CREDENTIALS_RESENT',
    entityType: 'Internship',
    entityId: internship._id,
    newValue: {
      internUserId: user._id,
      email: user.email,
      credentialsEmailStatus: internship.credentialsEmailStatus,
    },
  });

  return sendSuccess(res, {
    message: emailResult.sent
      ? 'New temporary password generated and emailed to the intern.'
      : 'Password was reset, but email delivery failed. Please verify SMTP settings and retry.',
    data: {
      credentialsEmailStatus: internship.credentialsEmailStatus,
      credentialsEmailError: internship.credentialsEmailError || '',
      tempPasswordExpiresAt: expiresAt,
    },
  });
});

export const deactivateInternAccount = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid internship ID', 400);
  }

  const internship = await Internship.findById(id).populate('candidateId', 'fullName email');
  if (!internship) throw new AppError('Internship record not found', 404);

  const user = await resolveLinkedInternUser(internship);
  if (!user || user.role !== 'intern') {
    throw new AppError('No linked intern login account found for this internship.', 404);
  }

  user.isActive = false;
  user.accountStatus = 'INACTIVE';
  await user.save();

  await LoginOtp.updateMany(
    { userId: user._id, consumed: false },
    { $set: { consumed: true } }
  );

  await recordActivity({
    actor: req.user,
    action: 'INTERN_ACCOUNT_DEACTIVATED',
    entityType: 'Internship',
    entityId: internship._id,
    newValue: { internUserId: user._id, email: user.email },
  });

  return sendSuccess(res, {
    message: 'Intern login account deactivated successfully.',
    data: { internUserId: user._id, isActive: false, accountStatus: 'INACTIVE' },
  });
});
