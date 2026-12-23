import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  validateEmail,
  sendOtp,
  resendOtp,
  verifyOtp,
  checkVerificationStatus,
} from '../controllers/emailVerificationController.js';

const router = Router();

const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many verification code requests. Please try again later.',
  },
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many verification attempts. Please try again later.',
  },
});

router.post('/validate', validateEmail);
router.post('/send-otp', otpSendLimiter, sendOtp);
router.post('/resend-otp', otpSendLimiter, resendOtp);
router.post('/verify-otp', otpVerifyLimiter, verifyOtp);
router.get('/status', checkVerificationStatus);

export default router;
