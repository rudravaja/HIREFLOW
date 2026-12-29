import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  login,
  verifyLoginOtp,
  resendLoginOtp,
  requestForgotPassword,
  verifyForgotPasswordOtp,
  resendForgotPasswordOtp,
  resetForgotPassword,
  refresh,
  logout,
  getMe,
  updateProfile,
  changePassword,
  serveAvatarFile,
  verifyActivationToken,
  setPasswordWithToken,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadAvatar } from '../middleware/upload.js';
import {
  loginSchema,
  verifyLoginOtpSchema,
  resendLoginOtpSchema,
  forgotPasswordSchema,
  verifyForgotPasswordOtpSchema,
  resendForgotPasswordOtpSchema,
  resetForgotPasswordSchema,
  setPasswordWithTokenSchema,
  updateProfileSchema,
  changePasswordSchema,
} from '../validators/authValidator.js';

const router = Router();

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many OTP verification attempts. Please sign in again later.' },
});

const otpResendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many OTP resend requests. Please try again later.' },
});

router.post('/login', validate(loginSchema), login);
router.post('/verify-login-otp', otpVerifyLimiter, validate(verifyLoginOtpSchema), verifyLoginOtp);
router.post('/resend-login-otp', otpResendLimiter, validate(resendLoginOtpSchema), resendLoginOtp);
router.post('/forgot-password', otpResendLimiter, validate(forgotPasswordSchema), requestForgotPassword);
router.post('/forgot-password/verify-otp', otpVerifyLimiter, validate(verifyForgotPasswordOtpSchema), verifyForgotPasswordOtp);
router.post('/forgot-password/resend-otp', otpResendLimiter, validate(resendForgotPasswordOtpSchema), resendForgotPasswordOtp);
router.post('/forgot-password/reset', otpVerifyLimiter, validate(resetForgotPasswordSchema), resetForgotPassword);
router.get('/verify-activation-token', verifyActivationToken);
router.post('/set-password', otpVerifyLimiter, validate(setPasswordWithTokenSchema), setPasswordWithToken);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.get('/avatar-file/:fileName', serveAvatarFile);
router.get('/me', authenticate, getMe);
router.patch(
  '/profile',
  authenticate,
  uploadAvatar.single('avatar'),
  validate(updateProfileSchema),
  updateProfile
);
router.patch('/change-password', authenticate, validate(changePasswordSchema), changePassword);

export default router;
