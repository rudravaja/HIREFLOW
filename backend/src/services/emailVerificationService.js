import crypto from 'crypto';
import dns from 'dns/promises';
import { env } from '../config/env.js';
import { EmailVerification } from '../models/EmailVerification.js';
import { AppError } from '../utils/AppError.js';
import {
  isValidRecipientEmail,
  sendEmail,
  buildOtpVerificationEmail,
} from './emailService.js';

export const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
export const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const MAX_OTP_ATTEMPTS = 5;

const EMAIL_FORMAT_REGEX =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export const normalizeEmail = (rawEmail) => String(rawEmail ?? '').trim().toLowerCase();

export const hashOtp = (email, otp) => {
  const normalized = normalizeEmail(email);
  return crypto
    .createHmac('sha256', env.jwtAccessSecret)
    .update(`${normalized}:${String(otp).trim()}`)
    .digest('hex');
};

export const verifyOtpHash = (email, otp, storedHash) => {
  if (!storedHash || !otp) return false;
  const candidateHash = hashOtp(email, otp);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const checkExternalProvider = async (email) => {
  const { provider, apiKey } = env.emailVerification;
  if (!provider || !apiKey) {
    return { checked: false, valid: true };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    if (provider === 'zerobounce') {
      const url = `https://api.zerobounce.net/v2/validate?api_key=${encodeURIComponent(
        apiKey
      )}&email=${encodeURIComponent(email)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return { checked: false, valid: true };
      const data = await res.json();
      const badStatuses = new Set(['invalid', 'abuse', 'spamtrap', 'do_not_mail']);
      if (badStatuses.has(String(data.status || '').toLowerCase())) {
        return {
          checked: true,
          valid: false,
          code: 'PROVIDER_REJECTED',
          message: 'This email address appears undeliverable. Please use a valid personal or work email.',
        };
      }
      return { checked: true, valid: true, providerStatus: data.status };
    }

    if (provider === 'abstract') {
      const url = `https://emailvalidation.abstractapi.com/v1/?api_key=${encodeURIComponent(
        apiKey
      )}&email=${encodeURIComponent(email)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return { checked: false, valid: true };
      const data = await res.json();
      if (
        data?.is_valid_format?.value === false ||
        String(data?.deliverability || '').toUpperCase() === 'UNDELIVERABLE'
      ) {
        return {
          checked: true,
          valid: false,
          code: 'PROVIDER_REJECTED',
          message: 'This email address appears undeliverable. Please use a valid email.',
        };
      }
      return { checked: true, valid: true, providerStatus: data.deliverability };
    }

    return { checked: false, valid: true };
  } catch {
    // External API timeouts/outages should not block OTP verification
    return { checked: false, valid: true };
  } finally {
    clearTimeout(timeout);
  }
};

export const validateEmailAddress = async (
  rawEmail,
  { dnsResolver = dns, externalChecker = checkExternalProvider } = {}
) => {
  const email = normalizeEmail(rawEmail);

  if (!email || !EMAIL_FORMAT_REGEX.test(email) || !isValidRecipientEmail(email)) {
    return {
      valid: false,
      email,
      code: 'INVALID_FORMAT',
      message: 'Please enter a valid email address.',
    };
  }

  const domain = email.split('@')[1];
  let mxRecords = [];

  try {
    mxRecords = await dnsResolver.resolveMx(domain);
  } catch (err) {
    const code = err?.code;
    if (code === 'ENOTFOUND' || code === 'NXDOMAIN') {
      return {
        valid: false,
        email,
        code: 'DOMAIN_NOT_FOUND',
        message: 'Email domain does not exist. Please check for typos.',
      };
    }
    if (code === 'ENODATA' || code === 'ENODOMAIN') {
      // Check if domain exists at all via A/AAAA records
      let domainExists = false;
      try {
        const a = await dnsResolver.resolve4(domain);
        domainExists = Array.isArray(a) && a.length > 0;
      } catch {
        try {
          const aaaa = await dnsResolver.resolve6(domain);
          domainExists = Array.isArray(aaaa) && aaaa.length > 0;
        } catch {
          domainExists = false;
        }
      }

      if (!domainExists) {
        return {
          valid: false,
          email,
          code: 'DOMAIN_NOT_FOUND',
          message: 'Email domain does not exist. Please check for typos.',
        };
      }
      return {
        valid: false,
        email,
        code: 'NO_MX_RECORDS',
        message: 'This email domain is not configured to receive emails (missing MX records).',
      };
    }
    // Transient DNS errors (ETIMEOUT/EAI_AGAIN): do not falsely reject valid domains
  }

  if (Array.isArray(mxRecords)) {
    const validMx = mxRecords.filter((r) => r && r.exchange && r.exchange.trim() !== '');
    if (mxRecords.length > 0 && validMx.length === 0) {
      return {
        valid: false,
        email,
        code: 'NO_MX_RECORDS',
        message: 'This email domain cannot receive emails (null MX record).',
      };
    }
  }

  const providerResult = await externalChecker(email);
  if (!providerResult.valid) {
    return {
      valid: false,
      email,
      code: providerResult.code || 'PROVIDER_REJECTED',
      message: providerResult.message,
    };
  }

  return {
    valid: true,
    email,
    mxFound: true,
    providerChecked: providerResult.checked,
    message: 'Email domain verified. Please verify ownership with a 6-digit OTP.',
  };
};

export const sendOtpForEmail = async (rawEmail, { validationDeps } = {}) => {
  const validation = await validateEmailAddress(rawEmail, validationDeps);
  if (!validation.valid) {
    throw new AppError(validation.message, 400);
  }

  const email = validation.email;
  const now = new Date();
  const existing = await EmailVerification.findOne({ email });

  if (
    existing?.resendAvailableAt &&
    existing.resendAvailableAt > now &&
    existing.attempts < MAX_OTP_ATTEMPTS
  ) {
    const waitSec = Math.ceil((existing.resendAvailableAt.getTime() - now.getTime()) / 1000);
    throw new AppError(`Please wait ${waitSec}s before requesting another verification code.`, 429);
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtp(email, otp);
  const otpExpiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);
  const resendAvailableAt = new Date(now.getTime() + RESEND_COOLDOWN_MS);
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const record = await EmailVerification.findOneAndUpdate(
    { email },
    {
      $set: {
        email,
        otpHash,
        otpExpiresAt,
        attempts: 0,
        resendAvailableAt,
        status: 'pending',
        verifiedAt: null,
        expiresAt,
      },
    },
    { upsert: true, new: true }
  );

  const emailContent = buildOtpVerificationEmail({ otp, expiresMinutes: 5 });
  const emailRes = await sendEmail({
    to: email,
    ...emailContent,
    eventType: 'EMAIL_OTP_VERIFICATION',
    entityType: 'EmailVerification',
    entityId: record._id,
  });

  if (!emailRes.sent) {
    // Clear cooldown on delivery failure so user can retry
    await EmailVerification.updateOne(
      { _id: record._id },
      { $set: { resendAvailableAt: null } }
    ).catch(() => {});
    throw new AppError(
      emailRes.reason === 'EMAIL_NOTIFICATIONS_DISABLED'
        ? 'Email delivery is currently disabled by administrator.'
        : 'Unable to send verification code to this email. Please verify the address and try again.',
      502
    );
  }

  return {
    email,
    status: 'pending',
    expiresInSeconds: OTP_EXPIRY_MS / 1000,
    resendCooldownSeconds: RESEND_COOLDOWN_MS / 1000,
  };
};

export const verifyOtpForEmail = async (rawEmail, rawOtp) => {
  const email = normalizeEmail(rawEmail);
  const otp = String(rawOtp ?? '').trim();

  if (!/^\d{6}$/.test(otp)) {
    throw new AppError('Please enter a valid 6-digit verification code.', 400);
  }

  const record = await EmailVerification.findOne({ email });
  if (!record || !record.otpHash) {
    throw new AppError('No active verification code found. Please request a new code.', 400);
  }

  if (record.otpExpiresAt && record.otpExpiresAt < new Date()) {
    throw new AppError('Verification code has expired. Please request a new code.', 400);
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    throw new AppError(
      'Maximum incorrect attempts reached. Please request a new verification code.',
      429
    );
  }

  const isMatch = verifyOtpHash(email, otp, record.otpHash);
  if (!isMatch) {
    record.attempts += 1;
    await record.save();
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - record.attempts);
    if (remaining === 0) {
      record.resendAvailableAt = null;
      await record.save();
      throw new AppError(
        'Maximum incorrect attempts reached. Please request a new verification code.',
        429
      );
    }
    throw new AppError(
      `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      400
    );
  }

  const verifiedAt = new Date();
  record.status = 'verified';
  record.verifiedAt = verifiedAt;
  record.otpHash = '';
  record.otpExpiresAt = null;
  record.attempts = 0;
  record.expiresAt = new Date(verifiedAt.getTime() + 24 * 60 * 60 * 1000);
  await record.save();

  return {
    email,
    verified: true,
    status: 'verified',
    verifiedAt,
  };
};

export const getEmailVerificationStatus = async (rawEmail) => {
  const email = normalizeEmail(rawEmail);
  if (!email) {
    return { email: '', verified: false, status: 'unverified', verifiedAt: null, resendCooldownSeconds: 0 };
  }

  const record = await EmailVerification.findOne({ email }).lean();
  if (!record) {
    return { email, verified: false, status: 'unverified', verifiedAt: null, resendCooldownSeconds: 0 };
  }

  const now = Date.now();
  const resendCooldownSeconds =
    record.resendAvailableAt && new Date(record.resendAvailableAt).getTime() > now
      ? Math.ceil((new Date(record.resendAvailableAt).getTime() - now) / 1000)
      : 0;

  return {
    email,
    verified: record.status === 'verified',
    status: record.status,
    verifiedAt: record.verifiedAt || null,
    resendCooldownSeconds,
  };
};
