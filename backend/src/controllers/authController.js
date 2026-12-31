import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Internship } from '../models/Internship.js';
import { Employee } from '../models/Employee.js';
import { LoginOtp } from '../models/LoginOtp.js';
import { PasswordResetOtp } from '../models/PasswordResetOtp.js';
import {
  generateTokens,
  setAuthCookies,
  clearAuthCookies,
  getCookieNames,
  getUserRoles,
  normalizePortal,
  resolveRequestPortal,
  resolveRequestPortalRole,
} from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';
import {
  uploadAvatarFile,
  saveLocalAvatarFile,
  getLocalAvatarPath,
  deleteAvatarFile,
  removeLocalFile,
} from '../services/storageService.js';
import { isCloudinaryConfigured } from '../config/cloudinary.js';
import {
  sendEmail,
  buildLoginOtpEmail,
  buildPasswordResetOtpEmail,
  isValidRecipientEmail,
  isEmailConfigured,
} from '../services/emailService.js';

const LOGIN_OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
const LOGIN_OTP_COOLDOWN_MS = 45 * 1000; // 45 seconds
const MAX_LOGIN_OTP_ATTEMPTS = 5;

const hashChallengeToken = (token) =>
  crypto.createHash('sha256').update(String(token)).digest('hex');

const hashLoginOtp = (challengeTokenHash, userId, otp) =>
  crypto
    .createHmac('sha256', env.jwtAccessSecret)
    .update(`${challengeTokenHash}:${String(userId)}:${String(otp).trim()}`)
    .digest('hex');

const verifyLoginOtpHash = (challengeTokenHash, userId, otp, storedHash) => {
  const candidate = hashLoginOtp(challengeTokenHash, userId, otp);
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const maskEmail = (email) => {
  const [local = '', domain = ''] = String(email).split('@');
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local[0]}${'*'.repeat(Math.min(4, local.length - 2))}${local[local.length - 1]}@${domain}`;
};

const buildSafeUser = (user, portal = 'main') => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  roles: getUserRoles(user),
  portal,
  departmentId: user.departmentId,
  designation: user.designation,
  avatarUrl: user.avatarUrl || '',
  isActive: user.isActive,
  accountStatus:
    user.accountStatus ||
    (user.isActive
      ? user.mustChangePassword
        ? 'PASSWORD_CHANGE_REQUIRED'
        : 'ACTIVE'
      : 'INACTIVE'),
  mustChangePassword: Boolean(user.mustChangePassword),
  passwordChangedAt: user.passwordChangedAt || null,
  lastLoginAt: user.lastLoginAt,
});

const MAIN_PORTAL_ROLES = ['admin', 'recruiter', 'interviewer'];
const INTERN_PORTAL_ROLE_MAP = {
  guide: ['guide'],
  mentor: ['mentor'],
  intern: ['intern'],
};

const issueLoginOtpForUser = async (user, portal = 'main') => {
  if (!isValidRecipientEmail(user.email)) {
    throw new AppError(
      'Your account email cannot receive verification codes. Please ask an Admin to update your email to a valid address.',
      502
    );
  }
  if (!isEmailConfigured) {
    throw new AppError(
      'Email service is not configured. Please contact an administrator.',
      502
    );
  }

  const now = new Date();
  const challengeToken = crypto.randomBytes(32).toString('hex');
  const challengeTokenHash = hashChallengeToken(challengeToken);
  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashLoginOtp(challengeTokenHash, user._id, otp);

  const [, record] = await Promise.all([
    LoginOtp.updateMany(
      { userId: user._id, consumed: false, challengeTokenHash: { $ne: challengeTokenHash } },
      { $set: { consumed: true } }
    ),
    LoginOtp.create({
      userId: user._id,
      email: user.email,
      challengeTokenHash,
      otpHash,
      otpExpiresAt: new Date(now.getTime() + LOGIN_OTP_EXPIRY_MS),
      resendAvailableAt: new Date(now.getTime() + LOGIN_OTP_COOLDOWN_MS),
      attempts: 0,
      consumed: false,
      portal,
      expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
    }),
  ]);

  const emailContent = buildLoginOtpEmail({ name: user.name, otp, expiresMinutes: 5 });

  // Dispatch SMTP email asynchronously so Sign In responds immediately and opens OTP screen without blocking
  void sendEmail({
    to: user.email,
    ...emailContent,
    eventType: 'LOGIN_OTP',
    entityType: 'User',
    entityId: user._id,
  }).catch((err) => {
    console.error('Background login OTP email error:', err.message);
  });

  return {
    challengeToken,
    maskedEmail: maskEmail(user.email),
    role: user.role,
    expiresInSeconds: LOGIN_OTP_EXPIRY_MS / 1000,
    resendCooldownSeconds: LOGIN_OTP_COOLDOWN_MS / 1000,
  };
};

export const login = asyncHandler(async (req, res) => {
  const { email, password, portal, portalRole, mainRole } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash').lean();
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!user.isActive) {
    throw new AppError('Your account is deactivated. Please contact an administrator.', 403);
  }

  if (user.accountStatus === 'PENDING_ACTIVATION') {
    throw new AppError(
      'Your account is pending activation. Please click the Set Password link sent to your email first.',
      403
    );
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401);
  }

  if (
    user.mustChangePassword &&
    user.tempPasswordExpiresAt &&
    new Date(user.tempPasswordExpiresAt) < new Date()
  ) {
    throw new AppError(
      'Your temporary password has expired. Please contact HR Admin to resend login credentials.',
      401
    );
  }

  const targetPortal = portalRole ? 'intern_portal' : portal || 'main';
  const userRoles = getUserRoles(user);

  if (targetPortal === 'main') {
    if (!userRoles.some((r) => MAIN_PORTAL_ROLES.includes(r))) {
      throw new AppError('Invalid email or password', 401);
    }
    if (mainRole && !userRoles.includes(mainRole)) {
      const label = mainRole.charAt(0).toUpperCase() + mainRole.slice(1);
      throw new AppError(
        `This account does not have ${label} access. Please select an authorized role.`,
        403
      );
    }
  } else if (targetPortal === 'intern_portal') {
    const allowed = portalRole ? INTERN_PORTAL_ROLE_MAP[portalRole] || [] : [];
    if (!userRoles.some((r) => allowed.includes(r))) {
      throw new AppError(
        'This account does not have access to the selected Intern Management login. Please use the correct login page.',
        403
      );
    }
  }

  // Clear any previous session cookie for this portal/role so OTP verification cannot be bypassed
  // by reusing an old session cookie when starting a fresh login.
  clearAuthCookies(res, targetPortal, targetPortal === 'intern_portal' ? portalRole || user.role : null);

  const otpChallenge = await issueLoginOtpForUser(user, targetPortal);

  return sendSuccess(res, {
    message: 'Verification code sent to your registered email',
    data: {
      requiresOtp: true,
      portal: targetPortal,
      ...otpChallenge,
    },
  });
});

export const verifyLoginOtp = asyncHandler(async (req, res) => {
  const { challengeToken, otp } = req.body;
  const challengeTokenHash = hashChallengeToken(challengeToken);

  const record = await LoginOtp.findOne({ challengeTokenHash, consumed: false });
  if (!record) {
    throw new AppError('Login verification session is invalid or expired. Please sign in again.', 401);
  }

  const requestedPortal = resolveRequestPortal(req);
  if (requestedPortal && record.portal && requestedPortal !== record.portal) {
    throw new AppError('Verification session does not belong to this portal. Please sign in again.', 401);
  }

  if (record.otpExpiresAt < new Date()) {
    record.consumed = true;
    await record.save();
    throw new AppError('Verification code has expired. Please sign in again.', 401);
  }

  if (record.attempts >= MAX_LOGIN_OTP_ATTEMPTS) {
    record.consumed = true;
    await record.save();
    throw new AppError('Maximum incorrect OTP attempts reached. Please sign in again.', 429);
  }

  const isMatch = verifyLoginOtpHash(challengeTokenHash, record.userId, otp, record.otpHash);
  if (!isMatch) {
    record.attempts += 1;
    const remaining = Math.max(0, MAX_LOGIN_OTP_ATTEMPTS - record.attempts);
    if (remaining === 0) {
      record.consumed = true;
      await record.save();
      throw new AppError('Maximum incorrect OTP attempts reached. Please sign in again.', 429);
    }
    await record.save();
    throw new AppError(
      `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      400
    );
  }

  const user = await User.findById(record.userId);
  if (!user || !user.isActive) {
    record.consumed = true;
    await record.save();
    throw new AppError('User account is unavailable or deactivated', 403);
  }

  if (
    user.mustChangePassword &&
    user.tempPasswordExpiresAt &&
    new Date(user.tempPasswordExpiresAt) < new Date()
  ) {
    record.consumed = true;
    await record.save();
    throw new AppError(
      'Your temporary password has expired. Please contact HR Admin to resend login credentials.',
      401
    );
  }

  // Invalidate OTP immediately to prevent reuse
  record.consumed = true;
  await record.save();

  const sessionPortal = record.portal || 'main';
  const userRoles = getUserRoles(user);
  if (sessionPortal === 'main' && !userRoles.some((r) => MAIN_PORTAL_ROLES.includes(r))) {
    throw new AppError('This account does not have access to the Main Admin Portal.', 403);
  }
  if (sessionPortal === 'intern_portal' && !userRoles.some((r) => ['guide', 'mentor', 'intern'].includes(r))) {
    throw new AppError('This account does not have access to the Intern Management Portal.', 403);
  }

  const requestedRole = resolveRequestPortalRole(req);
  const cookieRole =
    sessionPortal === 'intern_portal'
      ? requestedRole && ['guide', 'mentor', 'intern'].includes(requestedRole)
        ? requestedRole
        : userRoles.find((r) => ['guide', 'mentor', 'intern'].includes(r)) || user.role
      : requestedRole && ['admin', 'recruiter', 'interviewer'].includes(requestedRole)
      ? requestedRole
      : null;

  if (sessionPortal === 'main' && cookieRole && !userRoles.includes(cookieRole)) {
    throw new AppError(`This account does not have ${cookieRole} access.`, 403);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = generateTokens(user, sessionPortal);
  setAuthCookies(res, tokens, sessionPortal, cookieRole);

  await recordActivity({
    actor: user,
    action: 'LOGIN_OTP_VERIFIED',
    entityType: 'User',
    entityId: user._id,
    newValue: { role: user.role, portal: sessionPortal },
  });

  return sendSuccess(res, {
    message: 'Logged in successfully',
    data: { user: buildSafeUser(user, sessionPortal) },
  });
});

export const resendLoginOtp = asyncHandler(async (req, res) => {
  const { challengeToken } = req.body;
  const challengeTokenHash = hashChallengeToken(challengeToken);

  const existing = await LoginOtp.findOne({ challengeTokenHash, consumed: false });
  if (!existing) {
    throw new AppError('Login verification session expired. Please sign in again.', 401);
  }

  const now = new Date();
  if (existing.resendAvailableAt > now) {
    const waitSec = Math.ceil((existing.resendAvailableAt.getTime() - now.getTime()) / 1000);
    throw new AppError(`Please wait ${waitSec}s before requesting a new code.`, 429);
  }

  const user = await User.findById(existing.userId);
  if (!user || !user.isActive) {
    existing.consumed = true;
    await existing.save();
    throw new AppError('User account is unavailable or deactivated', 403);
  }

  const nextChallenge = await issueLoginOtpForUser(user, existing.portal || 'main');

  return sendSuccess(res, {
    message: 'A new verification code has been sent to your email',
    data: nextChallenge,
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const requestedPortal = normalizePortal(resolveRequestPortal(req));
  const rawRole = resolveRequestPortalRole(req);
  const requestedRole =
    requestedPortal === 'intern_portal'
      ? rawRole && ['guide', 'mentor', 'intern'].includes(rawRole)
        ? rawRole
        : null
      : rawRole && ['admin', 'recruiter', 'interviewer'].includes(rawRole)
      ? rawRole
      : null;
  const names = getCookieNames(requestedPortal, requestedRole);
  const refreshToken = req.cookies?.[names.refresh];
  if (!refreshToken) {
    throw new AppError('Refresh token missing', 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.jwtRefreshSecret);
  } catch {
    clearAuthCookies(res, requestedPortal, requestedRole);
    throw new AppError('Invalid or expired refresh token', 401);
  }

  const tokenPortal = normalizePortal(decoded.portal);
  if (tokenPortal !== requestedPortal) {
    clearAuthCookies(res, requestedPortal, requestedRole);
    throw new AppError('Refresh token does not belong to this portal', 401);
  }

  const user = await User.findById(decoded.sub).select('-passwordHash').lean();
  if (!user || !user.isActive) {
    clearAuthCookies(res, requestedPortal, requestedRole);
    throw new AppError('User account unavailable', 401);
  }

  const userRoles = getUserRoles(user);
  const cookieRole =
    requestedPortal === 'intern_portal'
      ? requestedRole ||
        userRoles.find((r) => ['guide', 'mentor', 'intern'].includes(r)) ||
        user.role
      : requestedRole;

  if (requestedRole && !userRoles.includes(requestedRole)) {
    clearAuthCookies(res, requestedPortal, requestedRole);
    throw new AppError(`You do not have ${requestedRole} portal access`, 403);
  }

  const tokens = generateTokens(user, requestedPortal);
  setAuthCookies(res, tokens, requestedPortal, cookieRole);

  return sendSuccess(res, {
    message: 'Token refreshed',
    data: { user: buildSafeUser(user, requestedPortal) },
  });
});

export const logout = asyncHandler(async (req, res) => {
  const requestedPortal = normalizePortal(resolveRequestPortal(req));
  const rawRole = resolveRequestPortalRole(req);
  const requestedRole =
    requestedPortal === 'intern_portal'
      ? rawRole && ['guide', 'mentor', 'intern'].includes(rawRole)
        ? rawRole
        : null
      : rawRole && ['admin', 'recruiter', 'interviewer'].includes(rawRole)
      ? rawRole
      : null;
  clearAuthCookies(res, requestedPortal, requestedRole);
  return sendSuccess(res, { message: 'Logged out successfully' });
});

const buildUserProfilePayload = async (userId, fallbackPortal = 'main') => {
  const user = await User.findById(userId)
    .select('-passwordHash')
    .populate('departmentId', 'name')
    .lean();
  if (!user) return null;

  user.portal = fallbackPortal;
  user.roles = getUserRoles(user);

  if (user.role === 'intern') {
    const internship = await Internship.findOne({ internUserId: user._id })
      .sort({ createdAt: -1 })
      .populate('departmentId', 'name')
      .populate('positionId', 'title')
      .populate('mentorId', 'name email designation')
      .lean();

    if (internship) {
      user.roleProfile = {
        internCode: internship.internshipCode || '',
        department: internship.departmentId?.name || user.departmentId?.name || '',
        internshipDesignation: internship.positionId?.title || user.designation || '',
        assignedMentor: internship.mentorId?.name || 'Unassigned',
        startDate: internship.startDate || null,
        endDate: internship.endDate || null,
      };
    }
  } else if (user.role === 'mentor' || user.role === 'guide') {
    const [employee, assignedInterns] = await Promise.all([
      Employee.findOne({ email: user.email }).populate('departmentId', 'name').lean(),
      Internship.find({ mentorId: user._id, status: { $in: ['Active', 'Upcoming'] } })
        .select('internshipCode internUserId')
        .populate('internUserId', 'name')
        .lean(),
    ]);

    user.roleProfile = {
      employeeCode: employee?.employeeCode || '',
      department: employee?.departmentId?.name || user.departmentId?.name || '',
      designation: user.designation || employee?.designation || '',
      assignedInterns: assignedInterns.map((item) => ({
        id: item._id,
        internCode: item.internshipCode,
        name: item.internUserId?.name || 'Intern',
      })),
    };
  }

  return user;
};

export const getMe = asyncHandler(async (req, res) => {
  const user = await buildUserProfilePayload(req.user._id, req.user.portal || 'main');
  return sendSuccess(res, {
    data: { user: user || req.user },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, designation } = req.body;
  const updates = {};
  if (name !== undefined && name.trim()) updates.name = name.trim();
  // Interns cannot alter employment/internship designation directly
  if (designation !== undefined && req.user.role !== 'intern') {
    updates.designation = designation;
  }

  let localAvatarInfo = null;
  const previousAvatarPublicId = req.user.avatarPublicId || '';
  if (req.file) {
    // Save avatar locally immediately (~5ms) so response returns right away
    localAvatarInfo = await saveLocalAvatarFile(req.file);
    updates.avatarUrl = localAvatarInfo.url;
    updates.avatarPublicId = localAvatarInfo.publicId;
  }

  const updated = await User.findByIdAndUpdate(req.user._id, updates, { new: true })
    .select('-passwordHash')
    .lean();
  if (!updated) {
    throw new AppError('User not found', 404);
  }

  if (req.file) {
    const avatarFileForCloud = req.file;
    const targetUserId = req.user._id;
    void Promise.all([
      previousAvatarPublicId ? deleteAvatarFile(previousAvatarPublicId) : Promise.resolve(),
      isCloudinaryConfigured && localAvatarInfo
        ? uploadAvatarFile(avatarFileForCloud)
          .then(async (cloudInfo) => {
            if (cloudInfo?.url && cloudInfo?.publicId) {
              await User.findByIdAndUpdate(targetUserId, {
                $set: {
                  avatarUrl: cloudInfo.url,
                  avatarPublicId: cloudInfo.publicId,
                },
              });
              await removeLocalFile(localAvatarInfo.filePath);
            }
          })
          .catch((err) => {
            console.error('Background Cloudinary avatar sync error (local copy retained):', err.message);
          })
        : Promise.resolve(),
    ]).catch(() => { });
  }

  const user = {
    ...updated,
    roles: getUserRoles(updated),
    portal: req.user.portal || 'main',
  };

  return sendSuccess(res, {
    message: 'Profile updated',
    data: { user },
  });
});

export const serveAvatarFile = asyncHandler(async (req, res) => {
  const { fileName } = req.params;
  const filePath = getLocalAvatarPath(fileName);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Avatar not found', 404);
  }
  const ext = path.extname(fileName).toLowerCase();
  const contentType =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return fs.createReadStream(filePath).pipe(res);
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user) {
    throw new AppError('User account not found', 404);
  }

  if (req.user.role === 'intern' && !user.mustChangePassword) {
    throw new AppError(
      'Intern accounts cannot change their password here. Please use Forgot Password or contact HR Admin.',
      403
    );
  }

  const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Current password is incorrect', 400);
  }

  if (currentPassword === newPassword) {
    throw new AppError('New password must be different from your temporary password', 400);
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.mustChangePassword = false;
  user.tempPasswordExpiresAt = null;
  user.passwordChangedAt = new Date();
  user.accountStatus = 'ACTIVE';
  await user.save();

  await recordActivity({
    actor: req.user,
    action: 'PASSWORD_CHANGED',
    entityType: 'User',
    entityId: user._id,
  });

  return sendSuccess(res, {
    message: 'Password updated successfully',
    data: { user: buildSafeUser(user, req.user.portal || 'main') },
  });
});

export const requestForgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email }).lean();
  if (!user) {
    throw new AppError('No account found with that email address.', 404);
  }
  if (!user.isActive) {
    throw new AppError('Your account is deactivated. Please contact an administrator.', 403);
  }
  if (!isValidRecipientEmail(user.email)) {
    throw new AppError(
      'This account email cannot receive verification codes. Please ask an Admin to update your email.',
      502
    );
  }
  if (!isEmailConfigured) {
    throw new AppError('Email service is not configured. Please contact an administrator.', 502);
  }

  const now = new Date();
  const challengeToken = crypto.randomBytes(32).toString('hex');
  const challengeTokenHash = hashChallengeToken(challengeToken);
  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashLoginOtp(challengeTokenHash, user._id, otp);

  await PasswordResetOtp.updateMany(
    { userId: user._id, consumed: false },
    { $set: { consumed: true } }
  );
  await PasswordResetOtp.create({
    userId: user._id,
    email: user.email,
    challengeTokenHash,
    otpHash,
    otpExpiresAt: new Date(now.getTime() + LOGIN_OTP_EXPIRY_MS),
    resendAvailableAt: new Date(now.getTime() + LOGIN_OTP_COOLDOWN_MS),
    attempts: 0,
    verified: false,
    consumed: false,
    expiresAt: new Date(now.getTime() + 20 * 60 * 1000),
  });

  const emailContent = buildPasswordResetOtpEmail({ name: user.name, otp, expiresMinutes: 5 });
  void sendEmail({
    to: user.email,
    ...emailContent,
    eventType: 'PASSWORD_RESET_OTP',
    entityType: 'User',
    entityId: user._id,
  }).catch((err) => {
    console.error('Background password reset OTP email error:', err.message);
  });

  return sendSuccess(res, {
    message: 'Password reset verification code sent to your email',
    data: {
      challengeToken,
      maskedEmail: maskEmail(user.email),
      expiresInSeconds: LOGIN_OTP_EXPIRY_MS / 1000,
      resendCooldownSeconds: LOGIN_OTP_COOLDOWN_MS / 1000,
    },
  });
});

export const verifyForgotPasswordOtp = asyncHandler(async (req, res) => {
  const { challengeToken, otp } = req.body;
  const challengeTokenHash = hashChallengeToken(challengeToken);

  const record = await PasswordResetOtp.findOne({ challengeTokenHash, consumed: false });
  if (!record) {
    throw new AppError('Password reset session is invalid or expired. Please start again.', 401);
  }

  if (record.otpExpiresAt < new Date()) {
    record.consumed = true;
    await record.save();
    throw new AppError('Verification code has expired. Please request a new one.', 401);
  }

  if (record.attempts >= MAX_LOGIN_OTP_ATTEMPTS) {
    record.consumed = true;
    await record.save();
    throw new AppError('Maximum incorrect attempts reached. Please start again.', 429);
  }

  const isMatch = verifyLoginOtpHash(challengeTokenHash, record.userId, otp, record.otpHash);
  if (!isMatch) {
    record.attempts += 1;
    const remaining = Math.max(0, MAX_LOGIN_OTP_ATTEMPTS - record.attempts);
    if (remaining === 0) {
      record.consumed = true;
      await record.save();
      throw new AppError('Maximum incorrect attempts reached. Please start again.', 429);
    }
    await record.save();
    throw new AppError(
      `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      400
    );
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  record.verified = true;
  record.resetTokenHash = hashChallengeToken(resetToken);
  record.resetTokenExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await record.save();

  return sendSuccess(res, {
    message: 'Verification code confirmed. You may now set a new password.',
    data: {
      resetToken,
      maskedEmail: maskEmail(record.email),
    },
  });
});

export const resendForgotPasswordOtp = asyncHandler(async (req, res) => {
  const { challengeToken } = req.body;
  const challengeTokenHash = hashChallengeToken(challengeToken);

  const record = await PasswordResetOtp.findOne({
    challengeTokenHash,
    consumed: false,
    verified: false,
  });
  if (!record) {
    throw new AppError('Password reset session is invalid or expired. Please start again.', 401);
  }

  const now = new Date();
  if (record.resendAvailableAt > now) {
    const waitSec = Math.ceil((record.resendAvailableAt.getTime() - now.getTime()) / 1000);
    throw new AppError(`Please wait ${waitSec}s before requesting another code.`, 429);
  }

  const user = await User.findById(record.userId).lean();
  if (!user || !user.isActive) {
    record.consumed = true;
    await record.save();
    throw new AppError('User account is unavailable or deactivated.', 403);
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  record.otpHash = hashLoginOtp(challengeTokenHash, user._id, otp);
  record.otpExpiresAt = new Date(now.getTime() + LOGIN_OTP_EXPIRY_MS);
  record.resendAvailableAt = new Date(now.getTime() + LOGIN_OTP_COOLDOWN_MS);
  record.attempts = 0;
  await record.save();

  const emailContent = buildPasswordResetOtpEmail({ name: user.name, otp, expiresMinutes: 5 });
  void sendEmail({
    to: user.email,
    ...emailContent,
    eventType: 'PASSWORD_RESET_OTP_RESEND',
    entityType: 'User',
    entityId: user._id,
  }).catch((err) => {
    console.error('Background password reset resend email error:', err.message);
  });

  return sendSuccess(res, {
    message: 'A new verification code has been sent to your email',
    data: {
      maskedEmail: maskEmail(user.email),
      expiresInSeconds: LOGIN_OTP_EXPIRY_MS / 1000,
      resendCooldownSeconds: LOGIN_OTP_COOLDOWN_MS / 1000,
    },
  });
});

export const resetForgotPassword = asyncHandler(async (req, res) => {
  const { resetToken, newPassword } = req.body;
  const resetTokenHash = hashChallengeToken(resetToken);

  const record = await PasswordResetOtp.findOne({
    resetTokenHash,
    verified: true,
    consumed: false,
  });
  if (!record || !record.resetTokenExpiresAt || record.resetTokenExpiresAt < new Date()) {
    throw new AppError('Password reset authorization has expired. Please start again.', 401);
  }

  const user = await User.findById(record.userId).select('+passwordHash');
  if (!user || !user.isActive) {
    record.consumed = true;
    await record.save();
    throw new AppError('User account is unavailable or deactivated.', 403);
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.mustChangePassword = false;
  user.tempPasswordExpiresAt = null;
  user.passwordChangedAt = new Date();
  user.accountStatus = 'ACTIVE';
  await user.save();

  record.consumed = true;
  await Promise.all([
    record.save(),
    LoginOtp.updateMany({ userId: user._id, consumed: false }, { $set: { consumed: true } }),
  ]);

  await recordActivity({
    actor: user,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'User',
    entityId: user._id,
  });

  return sendSuccess(res, {
    message: 'Password reset successfully. You can now sign in with your new password.',
  });
});

export const verifyActivationToken = asyncHandler(async (req, res) => {
  const token = String(req.query?.token || '').trim();
  if (!token || token.length < 32) {
    throw new AppError('Invalid or missing activation link.', 400);
  }

  const tokenHash = hashChallengeToken(token);
  const user = await User.findOne({
    activationTokenHash: tokenHash,
    accountStatus: { $in: ['PENDING_ACTIVATION', 'ACTIVE', 'PASSWORD_CHANGE_REQUIRED'] },
  })
    .select('name email role roles activationTokenExpiresAt isActive accountStatus')
    .lean();

  if (
    !user ||
    (!user.isActive && user.accountStatus !== 'PENDING_ACTIVATION') ||
    !user.activationTokenExpiresAt ||
    new Date(user.activationTokenExpiresAt) < new Date()
  ) {
    throw new AppError('This password setup link is invalid or has expired. Please ask HR Admin to send a new link.', 401);
  }

  return sendSuccess(res, {
    data: {
      name: user.name,
      email: user.email,
      roles: getUserRoles(user),
      expiresAt: user.activationTokenExpiresAt,
    },
  });
});

export const setPasswordWithToken = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = hashChallengeToken(token);

  const user = await User.findOne({
    activationTokenHash: tokenHash,
    accountStatus: { $in: ['PENDING_ACTIVATION', 'ACTIVE', 'PASSWORD_CHANGE_REQUIRED'] },
  }).select('+activationTokenHash +passwordHash');

  if (
    !user ||
    (!user.isActive && user.accountStatus !== 'PENDING_ACTIVATION') ||
    !user.activationTokenExpiresAt ||
    new Date(user.activationTokenExpiresAt) < new Date()
  ) {
    throw new AppError('This password setup link is invalid or has expired. Please ask HR Admin to send a new link.', 401);
  }

  user.passwordHash = await bcrypt.hash(password, 12);
  user.activationTokenHash = null;
  user.activationTokenExpiresAt = null;
  user.accountStatus = 'ACTIVE';
  user.mustChangePassword = false;
  user.passwordChangedAt = new Date();
  user.isActive = true;
  await user.save();

  await recordActivity({
    actor: user,
    action: 'USER_ACCOUNT_ACTIVATED',
    entityType: 'User',
    entityId: user._id,
    newValue: { email: user.email, roles: getUserRoles(user) },
  });

  return sendSuccess(res, {
    message: 'Password set successfully! You can now sign in with your email and new password.',
    data: {
      email: user.email,
      roles: getUserRoles(user),
    },
  });
});
