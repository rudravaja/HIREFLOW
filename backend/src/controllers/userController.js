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

const STAFF_ROLES = ['admin', 'recruiter', 'interviewer', 'guide', 'mentor'];

export const listUsers = asyncHandler(async (req, res) => {
  const { role, isActive, search, includeInterns, page = 1, limit = 20 } = req.query;
  const baseScope = includeInterns === 'true' ? {} : { role: { $in: STAFF_ROLES } };
  const filter = { ...baseScope };
  if (role) filter.role = role;
  if (isActive !== undefined && isActive !== '') filter.isActive = isActive === 'true';
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));
  const skip = (pageNum - 1) * limitNum;

  const [users, total, totalUsers, activeUsers, inactiveUsers] = await Promise.all([
    User.find(filter)
      .select('-passwordHash')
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

  return sendSuccess(res, {
    data: users,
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

export const listAssignableUsers = asyncHandler(async (req, res) => {
  const { role } = req.query;
  const filter = { isActive: true };
  if (role) {
    filter.role = { $in: role.split(',') };
  } else {
    filter.role = { $ne: 'intern' };
  }
  const users = await User.find(filter)
    .select('name email role designation departmentId')
    .sort({ name: 1 })
    .lean();

  return sendSuccess(res, { data: users });
});

export const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role, departmentId, designation } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError('A user with this email already exists', 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role,
    departmentId: departmentId || null,
    designation,
  });

  await recordActivity({
    actor: req.user,
    action: 'USER_CREATED',
    entityType: 'User',
    entityId: user._id,
    newValue: { name: user.name, email: user.email, role: user.role },
  });

  const safeUser = user.toObject();
  delete safeUser.passwordHash;

  return sendSuccess(res, {
    statusCode: 201,
    message: 'User created successfully',
    data: safeUser,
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

  await recordActivity({
    actor: req.user,
    action: 'USER_UPDATED',
    entityType: 'User',
    entityId: updated._id,
    oldValue,
    newValue: {
      name: updated.name,
      email: updated.email,
      role: updated.role,
      isActive: updated.isActive,
    },
  });

  return sendSuccess(res, {
    message: 'User updated successfully',
    data: updated,
  });
});

const generateTempPassword = (length = 12) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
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

  const [hasInternships, hasTasks, hasLogs, hasSubmissions, hasEvaluations, hasEmployees] =
    await Promise.all([
      Internship.exists({ $or: [{ internUserId: id }, { mentorId: id }] }),
      InternTask.exists({ $or: [{ internUserId: id }, { mentorId: id }] }),
      DailyWorkLog.exists({ internId: id }),
      TaskSubmission.exists({ $or: [{ internId: id }, { reviewedBy: id }] }),
      InternEvaluation.exists({ $or: [{ internId: id }, { mentorId: id }] }),
      Employee.exists({ reportingManagerId: id }),
    ]);

  const hasLinkedRecords = Boolean(
    existing.role === 'intern' ||
      hasInternships ||
      hasTasks ||
      hasLogs ||
      hasSubmissions ||
      hasEvaluations ||
      hasEmployees
  );

  if (hasLinkedRecords) {
    existing.isActive = false;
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
      message: 'User account deactivated and linked historical records preserved',
      data: { _id: id, deactivated: true },
    });
  }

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
    },
  });

  return sendSuccess(res, {
    message: 'User deleted successfully',
    data: { _id: id, deactivated: false },
  });
});
