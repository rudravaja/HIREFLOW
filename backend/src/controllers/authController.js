import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { generateTokens, setAuthCookies, clearAuthCookies } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!user.isActive) {
    throw new AppError('Your account is deactivated. Please contact an administrator.', 403);
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = generateTokens(user);
  setAuthCookies(res, tokens);

  const safeUser = {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    departmentId: user.departmentId,
    designation: user.designation,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
  };

  return sendSuccess(res, {
    message: 'Logged in successfully',
    data: { user: safeUser },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) {
    throw new AppError('Refresh token missing', 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.jwtRefreshSecret);
  } catch {
    clearAuthCookies(res);
    throw new AppError('Invalid or expired refresh token', 401);
  }

  const user = await User.findById(decoded.sub).select('-passwordHash').lean();
  if (!user || !user.isActive) {
    clearAuthCookies(res);
    throw new AppError('User account unavailable', 401);
  }

  const tokens = generateTokens(user);
  setAuthCookies(res, tokens);

  return sendSuccess(res, {
    message: 'Token refreshed',
    data: { user },
  });
});

export const logout = asyncHandler(async (req, res) => {
  clearAuthCookies(res);
  return sendSuccess(res, { message: 'Logged out successfully' });
});

export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    data: { user: req.user },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, designation } = req.body;
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { ...(name !== undefined && { name }), ...(designation !== undefined && { designation }) },
    { new: true }
  )
    .select('-passwordHash')
    .lean();

  return sendSuccess(res, {
    message: 'Profile updated',
    data: { user },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');

  const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Current password is incorrect', 400);
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();

  await recordActivity({
    actor: req.user,
    action: 'PASSWORD_CHANGED',
    entityType: 'User',
    entityId: user._id,
  });

  return sendSuccess(res, { message: 'Password updated successfully' });
});
