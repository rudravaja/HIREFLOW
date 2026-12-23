import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AppError } from '../utils/AppError.js';
import {
  validateEmailAddress,
  sendOtpForEmail,
  verifyOtpForEmail,
  getEmailVerificationStatus,
} from '../services/emailVerificationService.js';

export const validateEmail = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) {
    throw new AppError('Email address is required', 400);
  }
  const result = await validateEmailAddress(email);
  return sendSuccess(res, { data: result });
});

export const sendOtp = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) {
    throw new AppError('Email address is required', 400);
  }
  const result = await sendOtpForEmail(email);
  return sendSuccess(res, {
    message: 'Verification code sent to your email address',
    data: result,
  });
});

export const resendOtp = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) {
    throw new AppError('Email address is required', 400);
  }
  const result = await sendOtpForEmail(email);
  return sendSuccess(res, {
    message: 'A new verification code has been sent to your email address',
    data: result,
  });
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) {
    throw new AppError('Email address and 6-digit OTP are required', 400);
  }
  const result = await verifyOtpForEmail(email, otp);
  return sendSuccess(res, {
    message: 'Email verified successfully',
    data: result,
  });
});

export const checkVerificationStatus = asyncHandler(async (req, res) => {
  const { email } = req.query;
  const result = await getEmailVerificationStatus(email);
  return sendSuccess(res, { data: result });
});
