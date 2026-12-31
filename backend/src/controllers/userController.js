import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Internship } from '../models/Internship.js';
import { InternTask } from '../models/InternTask.js';
import { DailyWorkLog } from '../models/DailyWorkLog.js';
import { TaskSubmission } from '../models/TaskSubmission.js';
import { InternEvaluation } from '../models/InternEvaluation.js';
import { Employee } from '../models/Employee.js';
import { LoginOtp } from '../models/LoginOtp.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';
import { deleteAvatarFile } from '../services/storageService.js';
import { getUserRoles } from '../middleware/auth.js';
import { env } from '../config/env.js';
import {
  sendEmail,
  buildRoleInvitationEmail,
  buildRoleUpdatedEmail,
} from '../services/emailService.js';

const STAFF_ROLES = ['admin', 'recruiter', 'interviewer', 'guide', 'mentor'];
const ACTIVATION_EXPIRY_HOURS = 48;

const hashActivationToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken)).digest('hex');

const normalizeRolesList = (primaryRole, rolesInput) => {
  const arr = Array.isArray(rolesInput) && rolesInput.length > 0 ? rolesInput : [];
  const merged = primaryRole ? [primaryRole, ...arr] : [...arr];
  return Array.from(new Set(merged.filter(Boolean)));
};

const getBaseClientUrl = () => env.clientUrl.split(',')[0].trim().replace(/\/$/, '');

const getPortalLoginUrlForRole = (role) => {
  const base = getBaseClientUrl();
  if (role === 'mentor') return `${base}/intern-management/login/mentor`;
  if (role === 'guide') return `${base}/intern-management/login/guide`;
  if (role === 'intern') return `${base}/intern-management/login/intern`;
  return `${base}/admin/login`;
};

const formatRoleLabel = (r) => (r ? r.charAt(0).toUpperCase() + r.slice(1) : '');

const dispatchRoleChangeEmail = ({ targetUser, oldRoles, newRoles }) => {
  const addedRoles = newRoles.filter((r) => !oldRoles.includes(r));
  const removedRoles = oldRoles.filter((r) => !newRoles.includes(r));
  if (addedRoles.length === 0 && removedRoles.length === 0) return;

  const targetEmail = String(targetUser?.email || '').trim();
  if (!targetEmail) return;

  if (addedRoles.length > 0) {
    const primaryAdded = addedRoles[0];
    const emailPayload = buildRoleUpdatedEmail({
      name: targetUser.name,
      email: targetEmail,
      addedRole: primaryAdded,
      allRoles: newRoles,
      portalUrl: getPortalLoginUrlForRole(primaryAdded),
    });
    void sendEmail({
      to: targetEmail,
      ...emailPayload,
      eventType: 'USER_ROLES_UPDATED',
      entityType: 'User',
      entityId: targetUser._id,
    }).catch(() => {});
    return;
  }

  // Only roles were removed
  const removedLabel = removedRoles.map(formatRoleLabel).join(', ');
  const remainingLabel = newRoles.map(formatRoleLabel).join(', ');
  const portalUrl = getPortalLoginUrlForRole(newRoles[0] || targetUser.role);
  const text = [
    `Hello ${targetUser.name},`,
    '',
    `Your HireFlow access roles have been updated by an administrator.`,
    `Removed Role(s): ${removedLabel}`,
    `Current Assigned Role(s): ${remainingLabel}`,
    '',
    'Your existing password and account information remain unchanged.',
    `Sign in: ${portalUrl}`,
  ].join('\n');
  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#0f172a;">HireFlow Role Access Updated</h2>
      <p style="color:#475569;font-size:14px;">Hello ${targetUser.name},</p>
      <p style="color:#475569;font-size:14px;">Your HireFlow account roles have been updated by an administrator.</p>
      <p style="color:#0f172a;font-size:14px;"><strong>Removed Role(s):</strong> ${removedLabel}<br/><strong>Current Assigned Role(s):</strong> ${remainingLabel}</p>
      <p style="color:#475569;font-size:13px;">Your existing password and account information remain unchanged.</p>
      <p style="margin-top:20px;"><a href="${portalUrl}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px;font-size:14px;font-weight:600;">Open HireFlow</a></p>
    </div>
  `;

  void sendEmail({
    to: targetEmail,
    subject: `HireFlow Access Updated — Roles Changed`,
    html,
    text,
    eventType: 'USER_ROLES_UPDATED',
    entityType: 'User',
    entityId: targetUser._id,
  }).catch(() => {});
};

export const listUsers = asyncHandler(async (req, res) => {
  const { role, isActive, search, includeInterns, page = 1, limit = 20 } = req.query;
  const baseScope =
    includeInterns === 'true'
      ? {}
      : { $or: [{ role: { $in: STAFF_ROLES } }, { roles: { $in: STAFF_ROLES } }] };
  const filter = { ...baseScope };
  if (role) {
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ role }, { roles: role }] },
    ];
  }
  if (isActive !== undefined && isActive !== '') filter.isActive = isActive === 'true';
  if (search) {
    filter.$and = [
      ...(filter.$and || []),
      {
        $or: [
          { name: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
        ],
      },
    ];
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));
  const skip = (pageNum - 1) * limitNum;

  const [users, total, totalUsers, activeUsers, inactiveUsers] = await Promise.all([
    User.find(filter)
      .select('+passwordHash')
      .populate('departmentId', 'name code')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    User.countDocuments(filter),
    User.countDocuments(baseScope),
    User.countDocuments({ ...baseScope, isActive: true }),
    User.countDocuments({ ...baseScope, isActive: false }),
  ]);

  const enrichedUsers = users.map((u) => {
    const hasPasswordSet = Boolean(u.passwordHash && String(u.passwordHash).length > 0);
    const { passwordHash: _omit, activationTokenHash: _omitToken, ...safeUser } = u;
    return {
      ...safeUser,
      roles: getUserRoles(safeUser),
      hasPasswordSet,
    };
  });

  return sendSuccess(res, {
    data: enrichedUsers,
    meta: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      summary: {
        totalUsers,
        activeUsers,
        inactiveUsers,
      },
    },
  });
});

export const getUserAccessStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!id) {
    throw new AppError('User ID is required', 400);
  }
  const user = await User.findById(id)
    .select('+passwordHash name email role roles isActive accountStatus passwordChangedAt lastLoginAt')
    .lean();

  if (!user) {
    return sendSuccess(res, {
      data: {
        exists: false,
        hasValidCredentials: false,
        isPendingActivation: false,
        hasMentorRole: false,
        hasGuideRole: false,
        hasMentorAccess: false,
        hasGuideAccess: false,
        hasPortalAccess: false,
      },
    });
  }

  const roles = getUserRoles(user);
  const rawAccountStatus = user.accountStatus || (user.isActive ? 'ACTIVE' : 'INACTIVE');
  const isPendingActivation = rawAccountStatus === 'PENDING_ACTIVATION';
  const hasPasswordHash = Boolean(user.passwordHash && String(user.passwordHash).length > 0);
  // Never return passwordHash — expose only a safe boolean indicating credentials exist and are activated
  const hasValidCredentials = hasPasswordHash && !isPendingActivation;
  const isActive = Boolean(user.isActive) && rawAccountStatus !== 'INACTIVE';
  const hasMentorRole = roles.includes('mentor');
  const hasGuideRole = roles.includes('guide');
  // Actual panel access requires: active account + provisioned credentials + explicit role permission
  const hasMentorAccess = isActive && hasValidCredentials && hasMentorRole;
  const hasGuideAccess = isActive && hasValidCredentials && hasGuideRole;

  return sendSuccess(res, {
    data: {
      exists: true,
      userId: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      roles,
      isActive,
      accountStatus: rawAccountStatus,
      hasValidCredentials,
      isPendingActivation,
      hasMentorRole,
      hasGuideRole,
      hasMentorAccess,
      hasGuideAccess,
      hasPortalAccess: hasMentorAccess || hasGuideAccess,
    },
  });
});

export const listAssignableUsers = asyncHandler(async (req, res) => {
  const { role } = req.query;
  const filter = { isActive: true };
  if (role) {
    const requestedRoles = role.split(',').map((r) => r.trim()).filter(Boolean);
    filter.$or = [{ role: { $in: requestedRoles } }, { roles: { $in: requestedRoles } }];
  } else {
    filter.role = { $ne: 'intern' };
  }
  const users = await User.find(filter)
    .select('name email role roles designation departmentId')
    .sort({ name: 1 })
    .lean();

  return sendSuccess(res, {
    data: users.map((u) => ({ ...u, roles: getUserRoles(u) })),
  });
});

export const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role, roles, departmentId, designation } = req.body;

  if (role === 'admin' || (Array.isArray(roles) && roles.includes('admin'))) {
    throw new AppError(
      'Admin role cannot be assigned to other users from User Management.',
      403
    );
  }

  if (role === 'intern' || (Array.isArray(roles) && roles.includes('intern'))) {
    throw new AppError(
      'Intern accounts cannot be created from User Management. Please create interns through Internships.',
      400
    );
  }

  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError('A user with this email already exists', 409);
  }

  const finalRoles = normalizeRolesList(role, roles);
  const plainPassword =
    password && String(password).trim() ? String(password).trim() : generateTempPassword(12);
  const wasAutoGenerated = !(password && String(password).trim());
  const passwordHash = await bcrypt.hash(plainPassword, 12);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const rawToken = crypto.randomBytes(32).toString('hex');
  const activationTokenHash = hashActivationToken(rawToken);

  const user = await User.create({
    name,
    email,
    passwordHash,
    role,
    roles: finalRoles,
    departmentId: departmentId || null,
    designation,
    accountStatus: 'PASSWORD_CHANGE_REQUIRED',
    mustChangePassword: true,
    tempPasswordExpiresAt: expiresAt,
    activationTokenHash,
    activationTokenExpiresAt: expiresAt,
    invitationSentAt: new Date(),
  });

  const portalUrl = getPortalLoginUrlForRole(role);
  const setPasswordUrl = `${getBaseClientUrl()}/set-password?token=${encodeURIComponent(rawToken)}`;
  const roleLabel = finalRoles.map(formatRoleLabel).join(', ');
  const text = [
    `Hello ${user.name},`,
    '',
    `Your HireFlow account has been created with the role: ${roleLabel}.`,
    '',
    `Login Email: ${user.email}`,
    `Temporary Password: ${plainPassword}`,
    `Login URL: ${portalUrl}`,
    '',
    'Important: You must set a new permanent password within 24 hours.',
    `If you do not set a new password within 24 hours, both this temporary password and setup link will expire and you will need to request a new one from HR Admin.`,
    `Set New Password Link (expires in 24 hours): ${setPasswordUrl}`,
    '',
    'For your security, do not share these credentials with anyone.',
  ].join('\n');

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#0f172a;">Welcome to HireFlow</h2>
      <p style="color:#475569;font-size:14px;">Hello ${user.name},</p>
      <p style="color:#475569;font-size:14px;">Your HireFlow account has been created by an administrator. Here are your temporary login credentials:</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin:16px 0;font-size:14px;color:#0f172a;">
        <p style="margin:4px 0;"><strong>Role:</strong> ${roleLabel}</p>
        <p style="margin:4px 0;"><strong>Login Email:</strong> ${user.email}</p>
        <p style="margin:4px 0;"><strong>Temporary Password:</strong> <code>${plainPassword}</code></p>
        <p style="margin:4px 0;"><strong>Portal URL:</strong> <a href="${portalUrl}" style="color:#4f46e5;">${portalUrl}</a></p>
      </div>
      <p style="color:#b45309;font-size:13px;font-weight:600;">Important: You must create a new password within 24 hours. After 24 hours, this temporary password and setup link will expire and you will need to request a new one.</p>
      <p style="margin-top:20px;">
        <a href="${setPasswordUrl}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:10px 22px;border-radius:8px;font-size:14px;font-weight:600;">Set New Password</a>
      </p>
    </div>
  `;

  void sendEmail({
    to: user.email,
    subject: `Your HireFlow Account Credentials (${roleLabel})`,
    html,
    text,
    eventType: 'USER_ACCOUNT_CREATED',
    entityType: 'User',
    entityId: user._id,
  }).catch(() => {});

  await recordActivity({
    actor: req.user,
    action: 'USER_CREATED',
    entityType: 'User',
    entityId: user._id,
    newValue: { name: user.name, email: user.email, role: user.role, roles: finalRoles },
  });

  const safeUser = user.toObject();
  delete safeUser.passwordHash;
  delete safeUser.activationTokenHash;
  safeUser.roles = getUserRoles(safeUser);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'User created. Login credentials and 24-hour password setup link sent via email.',
    data: safeUser,
    meta: {
      expiresAt,
      ...(wasAutoGenerated ? { temporaryPassword: plainPassword } : {}),
    },
  });
});

export const updateUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await User.findById(id);
  if (!existing) {
    throw new AppError('User not found', 404);
  }

  // Prevent admin from deactivating or downgrading themselves
  if (req.user._id.toString() === id && req.body.isActive === false) {
    throw new AppError('You cannot deactivate your own account', 400);
  }
  if (req.user._id.toString() === id && req.body.role && req.body.role !== 'admin') {
    throw new AppError('You cannot change your own Admin role', 400);
  }

  const oldValue = {
    name: existing.name,
    email: existing.email,
    role: existing.role,
    isActive: existing.isActive,
    departmentId: existing.departmentId,
  };

  const updates = { ...req.body };
  delete updates.password;
  delete updates.passwordHash;
  if (Array.isArray(updates.roles) && updates.roles.length > 0) {
    const deduped = Array.from(new Set(updates.roles));
    if (deduped.includes('admin') && !getUserRoles(existing).includes('admin')) {
      throw new AppError('Admin role cannot be assigned to other users from User Management.', 403);
    }
    if (req.user._id.toString() === id && !deduped.includes('admin')) {
      throw new AppError('You cannot remove your own Admin role', 400);
    }
    updates.roles = deduped;
    if (!deduped.includes(updates.role || existing.role)) {
      updates.role = deduped[0];
    }
  } else if (updates.role) {
    if (updates.role === 'admin' && !getUserRoles(existing).includes('admin')) {
      throw new AppError('Admin role cannot be assigned to other users from User Management.', 403);
    }
    const merged = normalizeRolesList(updates.role, existing.roles);
    updates.roles = merged;
  }
  if (updates.email && updates.email !== existing.email) {
    const duplicate = await User.findOne({ email: updates.email, _id: { $ne: id } });
    if (duplicate) {
      throw new AppError('Another user with this email already exists', 409);
    }
  }
  if (updates.password) {
    updates.passwordHash = await bcrypt.hash(updates.password, 12);
    delete updates.password;
  }
  if (updates.departmentId === '') {
    updates.departmentId = null;
  }

  const updated = await User.findByIdAndUpdate(id, updates, { new: true })
    .select('-passwordHash')
    .populate('departmentId', 'name code')
    .lean();

  if (existing.isActive && updated.isActive === false) {
    await LoginOtp.updateMany(
      { userId: updated._id, consumed: false },
      { $set: { consumed: true } }
    );
    if (updated.role === 'intern') {
      await Internship.updateMany(
        {
          internUserId: updated._id,
          status: { $in: ['Upcoming', 'Active', 'On Leave'] },
        },
        {
          $set: {
            status: 'Discontinued',
            'completionReview.outcome': 'terminated',
            'completionReview.terminationReason': 'User account deactivated from User Management',
          },
        }
      );
    }
  }

  const oldRoles = getUserRoles(existing);
  const newRoles = getUserRoles(updated);

  dispatchRoleChangeEmail({
    targetUser: updated,
    oldRoles,
    newRoles,
  });

  await recordActivity({
    actor: req.user,
    action: 'USER_UPDATED',
    entityType: 'User',
    entityId: updated._id,
    oldValue: { ...oldValue, roles: oldRoles },
    newValue: {
      name: updated.name,
      email: updated.email,
      role: updated.role,
      roles: newRoles,
      isActive: updated.isActive,
    },
  });

  return sendSuccess(res, {
    message: 'User updated successfully',
    data: updated,
  });
});

const generateTempPassword = (length = 12) => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%&*';
  const all = upper + lower + digits + special;
  const pick = (set) => set[crypto.randomBytes(1)[0] % set.length];
  const chars = [pick(upper), pick(lower), pick(digits), pick(special)];
  const targetLen = Math.max(8, length);
  while (chars.length < targetLen) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomBytes(1)[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

export const resetUserPassword = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { password, generateTemporary } = req.body;

  const existing = await User.findById(id);
  if (!existing) {
    throw new AppError('User not found', 404);
  }

  const plainPassword = generateTemporary ? generateTempPassword(12) : password;
  existing.passwordHash = await bcrypt.hash(plainPassword, 12);
  await existing.save();

  await recordActivity({
    actor: req.user,
    action: 'USER_PASSWORD_RESET',
    entityType: 'User',
    entityId: existing._id,
    newValue: {
      name: existing.name,
      email: existing.email,
      role: existing.role,
      mode: generateTemporary ? 'temporary_generated' : 'admin_set',
    },
  });

  return sendSuccess(res, {
    message: 'Password reset successfully',
    data: {
      user: {
        _id: existing._id,
        name: existing.name,
        email: existing.email,
        role: existing.role,
      },
      ...(generateTemporary && { temporaryPassword: plainPassword }),
    },
  });
});

export const deleteUser = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (req.user._id.toString() === id) {
    throw new AppError('You cannot delete your own Admin account', 400);
  }

  const existing = await User.findById(id);
  if (!existing) {
    throw new AppError('User not found', 404);
  }

  // First click on Delete: deactivate an active user instead of immediately removing them
  if (existing.isActive) {
    existing.isActive = false;
    existing.accountStatus = 'INACTIVE';
    await existing.save();

    await LoginOtp.updateMany(
      { userId: existing._id, consumed: false },
      { $set: { consumed: true } }
    );

    if (existing.role === 'intern') {
      await Internship.updateMany(
        {
          internUserId: existing._id,
          status: { $in: ['Upcoming', 'Active', 'On Leave'] },
        },
        {
          $set: {
            status: 'Discontinued',
            'completionReview.approved': true,
            'completionReview.approvedBy': req.user._id,
            'completionReview.approvedAt': new Date(),
            'completionReview.outcome': 'terminated',
            'completionReview.terminationReason': 'User account deactivated from User Management',
          },
        }
      );
    }

    await recordActivity({
      actor: req.user,
      action: 'USER_DEACTIVATED',
      entityType: 'User',
      entityId: existing._id,
      oldValue: { isActive: true },
      newValue: {
        name: existing.name,
        email: existing.email,
        role: existing.role,
        isActive: false,
      },
    });

    return sendSuccess(res, {
      message: 'User account deactivated. Click delete again to permanently delete.',
      data: { _id: id, deactivated: true },
    });
  }

  // Second click on Delete (user is already inactive): permanently remove the user document
  // Historical internship/task/evaluation/employee documents are intentionally preserved.
  await LoginOtp.updateMany(
    { userId: existing._id, consumed: false },
    { $set: { consumed: true } }
  );

  if (existing.avatarPublicId) {
    await deleteAvatarFile(existing.avatarPublicId);
  }

  await User.findByIdAndDelete(id);

  await recordActivity({
    actor: req.user,
    action: 'USER_DELETED',
    entityType: 'User',
    entityId: existing._id,
    oldValue: {
      name: existing.name,
      email: existing.email,
      role: existing.role,
      isActive: false,
    },
  });

  return sendSuccess(res, {
    message: 'User permanently deleted successfully',
    data: { _id: id, deactivated: false, deleted: true },
  });
});

export const provisionRole = asyncHandler(async (req, res) => {
  const { email, name, roleToGrant, departmentId, designation } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    const currentRoles = getUserRoles(existing);
    if (currentRoles.includes(roleToGrant)) {
      return sendSuccess(res, {
        message: `${existing.name} already has ${roleToGrant} access. No duplicate account was created.`,
        data: {
          upgraded: false,
          alreadyAssigned: true,
          user: {
            _id: existing._id,
            name: existing.name,
            email: existing.email,
            role: existing.role,
            roles: currentRoles,
            accountStatus: existing.accountStatus,
            isActive: existing.isActive,
          },
        },
      });
    }

    const updatedRoles = Array.from(new Set([...currentRoles, roleToGrant]));
    existing.roles = updatedRoles;
    if (departmentId && !existing.departmentId) existing.departmentId = departmentId;
    if (designation && !existing.designation) existing.designation = designation;
    await existing.save();

    const portalUrl = `${getBaseClientUrl()}/intern-management/login/${roleToGrant}`;
    const emailPayload = buildRoleUpdatedEmail({
      name: existing.name,
      email: existing.email,
      addedRole: roleToGrant,
      allRoles: updatedRoles,
      portalUrl,
    });

    const emailRes = await sendEmail({
      to: existing.email,
      ...emailPayload,
      eventType: 'USER_ROLE_UPGRADED',
      entityType: 'User',
      entityId: existing._id,
    });

    await recordActivity({
      actor: req.user,
      action: 'USER_ROLE_GRANTED',
      entityType: 'User',
      entityId: existing._id,
      oldValue: { roles: currentRoles },
      newValue: { roles: updatedRoles, addedRole: roleToGrant },
    });

    return sendSuccess(res, {
      message: `${existing.name}'s existing account was upgraded with ${roleToGrant} access (same email & password).`,
      data: {
        upgraded: true,
        emailSent: Boolean(emailRes.sent),
        user: {
          _id: existing._id,
          name: existing.name,
          email: existing.email,
          role: existing.role,
          roles: updatedRoles,
          accountStatus: existing.accountStatus,
          isActive: existing.isActive,
        },
      },
    });
  }

  // Brand-new Mentor/Guide account: never generate or email a plain-text password
  if (!name || name.trim().length < 2) {
    throw new AppError('Full name is required when creating a new account.', 400);
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const activationTokenHash = hashActivationToken(rawToken);
  const activationTokenExpiresAt = new Date(Date.now() + ACTIVATION_EXPIRY_HOURS * 60 * 60 * 1000);
  const placeholderHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);

  const created = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash: placeholderHash,
    role: roleToGrant,
    roles: [roleToGrant],
    departmentId: departmentId || null,
    designation: designation || (roleToGrant === 'mentor' ? 'Senior Mentor' : 'Internship Guide'),
    isActive: true,
    accountStatus: 'PENDING_ACTIVATION',
    activationTokenHash,
    activationTokenExpiresAt,
    invitationSentAt: new Date(),
  });

  const activationUrl = `${getBaseClientUrl()}/set-password?token=${encodeURIComponent(rawToken)}`;
  const emailPayload = buildRoleInvitationEmail({
    name: created.name,
    email: created.email,
    roles: [roleToGrant],
    activationUrl,
    expiresHours: ACTIVATION_EXPIRY_HOURS,
  });

  const emailRes = await sendEmail({
    to: created.email,
    ...emailPayload,
    eventType: 'USER_ROLE_INVITATION',
    entityType: 'User',
    entityId: created._id,
  });

  await recordActivity({
    actor: req.user,
    action: 'USER_INVITED',
    entityType: 'User',
    entityId: created._id,
    newValue: { name: created.name, email: created.email, roles: [roleToGrant] },
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: emailRes.sent
      ? `New ${roleToGrant} account created and activation email sent.`
      : `New ${roleToGrant} account created, but invitation email failed. You can resend it from User Management.`,
    data: {
      created: true,
      emailSent: Boolean(emailRes.sent),
      emailError: emailRes.sent ? '' : emailRes.reason || 'Email delivery failed',
      user: {
        _id: created._id,
        name: created.name,
        email: created.email,
        role: created.role,
        roles: [roleToGrant],
        accountStatus: created.accountStatus,
        isActive: created.isActive,
      },
    },
  });
});

export const updateUserRoles = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const deduped = Array.from(new Set(req.body.roles));

  const existing = await User.findById(id);
  if (!existing) throw new AppError('User not found', 404);

  if (req.user._id.toString() === id && !deduped.includes('admin')) {
    throw new AppError('You cannot remove your own Admin role', 400);
  }

  const oldRoles = getUserRoles(existing);
  if (deduped.includes('admin') && !oldRoles.includes('admin')) {
    throw new AppError('Admin role cannot be assigned to other users from User Management.', 403);
  }
  existing.roles = deduped;
  if (!deduped.includes(existing.role)) {
    existing.role = deduped[0];
  }
  await existing.save();

  dispatchRoleChangeEmail({
    targetUser: existing,
    oldRoles,
    newRoles: deduped,
  });

  await recordActivity({
    actor: req.user,
    action: 'USER_ROLES_UPDATED',
    entityType: 'User',
    entityId: existing._id,
    oldValue: { roles: oldRoles },
    newValue: { roles: deduped, primaryRole: existing.role },
  });

  return sendSuccess(res, {
    message: 'User roles updated successfully',
    data: {
      _id: existing._id,
      name: existing.name,
      email: existing.email,
      role: existing.role,
      roles: deduped,
      isActive: existing.isActive,
      accountStatus: existing.accountStatus,
    },
  });
});

export const resendInvitation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await User.findById(id);
  if (!existing) throw new AppError('User not found', 404);

  if (existing.accountStatus !== 'PENDING_ACTIVATION') {
    throw new AppError('This account is already activated.', 400);
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  existing.activationTokenHash = hashActivationToken(rawToken);
  existing.activationTokenExpiresAt = new Date(Date.now() + ACTIVATION_EXPIRY_HOURS * 60 * 60 * 1000);
  existing.invitationSentAt = new Date();
  await existing.save();

  const roles = getUserRoles(existing);
  const activationUrl = `${getBaseClientUrl()}/set-password?token=${encodeURIComponent(rawToken)}`;
  const emailPayload = buildRoleInvitationEmail({
    name: existing.name,
    email: existing.email,
    roles,
    activationUrl,
    expiresHours: ACTIVATION_EXPIRY_HOURS,
  });

  const emailRes = await sendEmail({
    to: existing.email,
    ...emailPayload,
    eventType: 'USER_ROLE_INVITATION_RESENT',
    entityType: 'User',
    entityId: existing._id,
  });

  return sendSuccess(res, {
    message: emailRes.sent
      ? 'Invitation email resent successfully.'
      : 'Activation link regenerated, but email delivery failed.',
    data: { emailSent: Boolean(emailRes.sent) },
  });
});

export const sendPasswordSetupLink = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await User.findById(id);
  if (!existing) throw new AppError('User not found', 404);

  if (!existing.isActive && existing.accountStatus !== 'PENDING_ACTIVATION') {
    throw new AppError(
      'Cannot send a password setup link to an inactive account. Activate the account first.',
      400
    );
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + ACTIVATION_EXPIRY_HOURS * 60 * 60 * 1000);
  existing.activationTokenHash = hashActivationToken(rawToken);
  existing.activationTokenExpiresAt = expiresAt;
  existing.invitationSentAt = new Date();
  await existing.save();

  const roles = getUserRoles(existing);
  const activationUrl = `${getBaseClientUrl()}/set-password?token=${encodeURIComponent(rawToken)}`;
  const emailPayload = buildRoleInvitationEmail({
    name: existing.name,
    email: existing.email,
    roles,
    activationUrl,
    expiresHours: ACTIVATION_EXPIRY_HOURS,
  });

  const emailRes = await sendEmail({
    to: existing.email,
    ...emailPayload,
    eventType: 'USER_PASSWORD_RESET_LINK_SENT',
    entityType: 'User',
    entityId: existing._id,
  });

  await recordActivity({
    actor: req.user,
    action: 'USER_PASSWORD_LINK_SENT',
    entityType: 'User',
    entityId: existing._id,
    description: `Sent password setup/reset link to ${existing.email}`,
  });

  return sendSuccess(res, {
    message: emailRes.sent
      ? `Password setup link sent to ${existing.email}.`
      : 'Password setup link generated, but email delivery failed. Please verify SMTP settings.',
    data: {
      emailSent: Boolean(emailRes.sent),
      expiresAt,
    },
  });
});
