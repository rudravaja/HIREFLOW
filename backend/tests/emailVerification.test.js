import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import app from '../src/app.js';
import { Department } from '../src/models/Department.js';
import { Job } from '../src/models/Job.js';
import { User } from '../src/models/User.js';
import { EmailVerification } from '../src/models/EmailVerification.js';
import { Candidate } from '../src/models/Candidate.js';
import {
  validateEmailAddress,
  hashOtp,
  verifyOtpHash,
  verifyOtpForEmail,
  getEmailVerificationStatus,
  MAX_OTP_ATTEMPTS,
} from '../src/services/emailVerificationService.js';

let mongod;
let openJobId;

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const admin = await User.create({
    name: 'Test Admin',
    email: 'admin-verify-test@company.org',
    passwordHash: 'hashed',
    role: 'admin',
  });
  const dept = await Department.create({
    name: 'Engineering',
    code: 'ENG',
    isActive: true,
  });
  const job = await Job.create({
    title: 'Backend Engineer',
    slug: 'backend-engineer-test',
    departmentId: dept._id,
    description: 'Build APIs',
    employmentType: 'Full-time',
    status: 'open',
    createdBy: admin._id,
  });
  openJobId = String(job._id);
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('Email validation: valid domain with MX records', async () => {
  const res = await validateEmailAddress('candidate@validcompany.org', {
    dnsResolver: {
      resolveMx: async () => [{ exchange: 'mx1.validcompany.org', priority: 10 }],
    },
    externalChecker: async () => ({ checked: false, valid: true }),
  });
  assert.equal(res.valid, true);
  assert.equal(res.mxFound, true);
});

test('Email validation: rejects invalid format and placeholder domains', async () => {
  const bad1 = await validateEmailAddress('not-an-email');
  assert.equal(bad1.valid, false);
  assert.equal(bad1.code, 'INVALID_FORMAT');

  const bad2 = await validateEmailAddress('user@hireflow.local');
  assert.equal(bad2.valid, false);
  assert.equal(bad2.code, 'INVALID_FORMAT');
});

test('Email validation: rejects nonexistent domain', async () => {
  const res = await validateEmailAddress('user@nonexistent-xyz-domain.org', {
    dnsResolver: {
      resolveMx: async () => {
        const err = new Error('not found');
        err.code = 'ENOTFOUND';
        throw err;
      },
    },
  });
  assert.equal(res.valid, false);
  assert.equal(res.code, 'DOMAIN_NOT_FOUND');
});

test('Email validation: rejects domain without MX records', async () => {
  const res = await validateEmailAddress('user@nomx-domain.org', {
    dnsResolver: {
      resolveMx: async () => {
        const err = new Error('no data');
        err.code = 'ENODATA';
        throw err;
      },
      resolve4: async () => ['93.184.216.34'],
    },
  });
  assert.equal(res.valid, false);
  assert.equal(res.code, 'NO_MX_RECORDS');
});

test('Email validation: rejects email flagged by external provider', async () => {
  const res = await validateEmailAddress('bounce@gmail.com', {
    dnsResolver: {
      resolveMx: async () => [{ exchange: 'gmail-smtp-in.l.google.com', priority: 5 }],
    },
    externalChecker: async () => ({
      checked: true,
      valid: false,
      code: 'PROVIDER_REJECTED',
      message: 'Undeliverable',
    }),
  });
  assert.equal(res.valid, false);
  assert.equal(res.code, 'PROVIDER_REJECTED');
});

test('OTP hashing binds to exact email and never stores plaintext', () => {
  const otp = '482913';
  const hashed = hashOtp('user@gmail.com', otp);
  assert.notEqual(hashed, otp);
  assert.equal(verifyOtpHash('user@gmail.com', otp, hashed), true);
  assert.equal(verifyOtpHash('other@gmail.com', otp, hashed), false);
  assert.equal(verifyOtpHash('user@gmail.com', '000000', hashed), false);
});

test('OTP verification: incorrect, max attempts, expired, valid, and reuse prevention', async () => {
  const email = 'applicant@validorg.com';
  const otp = '654321';

  await EmailVerification.create({
    email,
    otpHash: hashOtp(email, otp),
    otpExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
    attempts: 0,
    resendAvailableAt: new Date(Date.now() + 60 * 1000),
    status: 'pending',
  });

  // Incorrect OTP increments attempts
  await assert.rejects(() => verifyOtpForEmail(email, '111111'), /Incorrect verification code/);
  let rec = await EmailVerification.findOne({ email });
  assert.equal(rec.attempts, 1);

  // Max attempts lockout
  rec.attempts = MAX_OTP_ATTEMPTS;
  await rec.save();
  await assert.rejects(() => verifyOtpForEmail(email, otp), /Maximum incorrect attempts/);

  // Expired OTP
  rec.attempts = 0;
  rec.otpExpiresAt = new Date(Date.now() - 1000);
  await rec.save();
  await assert.rejects(() => verifyOtpForEmail(email, otp), /expired/);

  // Valid OTP
  rec.otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
  await rec.save();
  const verified = await verifyOtpForEmail(email, otp);
  assert.equal(verified.verified, true);
  assert.equal(verified.status, 'verified');

  const statusCheck = await getEmailVerificationStatus(email);
  assert.equal(statusCheck.verified, true);

  // Reuse attempt must fail because otpHash is cleared
  await assert.rejects(() => verifyOtpForEmail(email, otp), /No active verification code/);
});

test('Public application submission requires verified email', async () => {
  const pdfBuffer = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');

  // Unverified email -> 403
  const resUnverified = await request(app)
    .post('/api/public/apply')
    .field('jobId', openJobId)
    .field('fullName', 'Unverified User')
    .field('email', 'unverified-user@validorg.com')
    .field('phone', '+91 9876543210')
    .field('location', 'Ahmedabad')
    .field('education', 'B.Tech')
    .field('skills', 'React, Node.js')
    .attach('resume', pdfBuffer, { filename: 'resume.pdf', contentType: 'application/pdf' });

  assert.equal(resUnverified.status, 403);

  // Verified email -> 201
  const verifiedEmail = 'verified-applicant@validorg.com';
  await EmailVerification.create({
    email: verifiedEmail,
    status: 'verified',
    verifiedAt: new Date(),
  });

  const resVerified = await request(app)
    .post('/api/public/apply')
    .field('jobId', openJobId)
    .field('fullName', 'Verified Applicant')
    .field('email', verifiedEmail)
    .field('phone', '+91 9876543210')
    .field('location', 'Ahmedabad')
    .field('education', 'B.Tech')
    .field('skills', 'React, Node.js')
    .attach('resume', pdfBuffer, { filename: 'resume.pdf', contentType: 'application/pdf' });

  assert.equal(resVerified.status, 201);
  assert.ok(resVerified.body.data.referenceCode);

  const saved = await Candidate.findOne({ email: verifiedEmail });
  assert.equal(saved.emailVerified, true);
  assert.equal(saved.emailVerificationStatus, 'Verified');
  assert.equal(saved.source, 'website');
});
