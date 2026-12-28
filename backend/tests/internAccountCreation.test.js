import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import supertest from 'supertest';

import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { Candidate } from '../src/models/Candidate.js';
import { Department } from '../src/models/Department.js';
import { InternshipPosition } from '../src/models/InternshipPosition.js';
import { Internship } from '../src/models/Internship.js';
import { Job } from '../src/models/Job.js';
import { generateTokens, PORTAL_COOKIES } from '../src/middleware/auth.js';

let mongod;
let admin;
let mentor;
let department;
let position;
let job;
let adminCookie;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const hash = await bcrypt.hash('Admin@1234', 10);
  admin = await User.create({
    name: 'HR Admin',
    email: 'hradmin@test.example',
    passwordHash: hash,
    role: 'admin',
    isActive: true,
  });
  mentor = await User.create({
    name: 'Senior Mentor',
    email: 'mentor@test.example',
    passwordHash: hash,
    role: 'mentor',
    isActive: true,
  });
  department = await Department.create({ name: 'Engineering', code: 'ENG', isActive: true });
  position = await InternshipPosition.create({
    title: 'Backend Intern',
    departmentId: department._id,
    isActive: true,
  });
  job = await Job.create({
    title: 'Backend Intern',
    slug: 'backend-intern-test',
    departmentId: department._id,
    description: 'Backend internship role for testing.',
    employmentType: 'Internship',
    location: 'Hybrid',
    createdBy: admin._id,
  });

  const tokens = generateTokens(admin, 'main');
  adminCookie = `${PORTAL_COOKIES.main.access}=${tokens.accessToken}`;
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('1. Creating internship creates intern User with candidate email, hashed temp password, and PASSWORD_CHANGE_REQUIRED', async () => {
  const candidate = await Candidate.create({
    candidateCode: 'CAN-T001',
    fullName: 'Alice Intern',
    email: 'alice.intern@test.example',
    phone: '9999999999',
    departmentId: department._id,
    jobId: job._id,
    stage: 'Offer',
  });

  const res = await supertest(app)
    .post('/api/internships')
    .set('Cookie', adminCookie)
    .set('X-HireFlow-Portal', 'main')
    .send({
      candidateId: String(candidate._id),
      departmentId: String(department._id),
      positionId: String(position._id),
      mentorId: String(mentor._id),
      startDate: '2026-12-28',
      endDate: '2027-03-28',
      duration: '3 Months',
      workMode: 'Hybrid',
      status: 'Active',
      createInternAccount: true,
      temporaryPassword: 'TempPassword@99',
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.meta.accountCreated, true);
  assert.ok(res.body.data.internUserId);

  const createdUser = await User.findOne({ email: 'alice.intern@test.example' }).select('+passwordHash');
  assert.ok(createdUser);
  assert.equal(createdUser.role, 'intern');
  assert.equal(createdUser.mustChangePassword, true);
  assert.equal(createdUser.accountStatus, 'PASSWORD_CHANGE_REQUIRED');
  assert.equal(String(createdUser.candidateId), String(candidate._id));
  assert.ok(createdUser.tempPasswordExpiresAt);
  assert.notEqual(createdUser.passwordHash, 'TempPassword@99');
  assert.equal(await bcrypt.compare('TempPassword@99', createdUser.passwordHash), true);
  // Plaintext password must never be echoed in response
  assert.equal(JSON.stringify(res.body).includes('TempPassword@99'), false);
});

test('2. Duplicate active internship for same candidate is rejected with 409', async () => {
  const candidate = await Candidate.findOne({ email: 'alice.intern@test.example' });
  const res = await supertest(app)
    .post('/api/internships')
    .set('Cookie', adminCookie)
    .set('X-HireFlow-Portal', 'main')
    .send({
      candidateId: String(candidate._id),
      departmentId: String(department._id),
      positionId: String(position._id),
      startDate: '2026-12-28',
      endDate: '2027-03-28',
      createInternAccount: true,
    });

  assert.equal(res.status, 409);
});

test('3. Staff email cannot be duplicated into an intern account', async () => {
  const staffCandidate = await Candidate.create({
    candidateCode: 'CAN-T002',
    fullName: 'Duplicate Staff',
    email: 'mentor@test.example',
    phone: '8888888888',
    departmentId: department._id,
    jobId: job._id,
    stage: 'Offer',
  });

  const res = await supertest(app)
    .post('/api/internships')
    .set('Cookie', adminCookie)
    .set('X-HireFlow-Portal', 'main')
    .send({
      candidateId: String(staffCandidate._id),
      departmentId: String(department._id),
      positionId: String(position._id),
      startDate: '2026-12-28',
      endDate: '2027-03-28',
      createInternAccount: true,
    });

  assert.equal(res.status, 409);
});

test('4. Intern with mustChangePassword can change temporary password and becomes ACTIVE', async () => {
  const internUser = await User.findOne({ email: 'alice.intern@test.example' });
  const internTokens = generateTokens(internUser, 'intern_portal');
  const internCookie = `${PORTAL_COOKIES.intern_portal.access}=${internTokens.accessToken}`;

  const res = await supertest(app)
    .patch('/api/auth/change-password')
    .set('Cookie', internCookie)
    .set('X-HireFlow-Portal', 'intern_portal')
    .send({
      currentPassword: 'TempPassword@99',
      newPassword: 'NewStrongPassword@2027',
    });

  assert.equal(res.status, 200);
  assert.equal(res.body.data.user.mustChangePassword, false);
  assert.equal(res.body.data.user.accountStatus, 'ACTIVE');

  const updated = await User.findById(internUser._id).select('+passwordHash');
  assert.equal(updated.mustChangePassword, false);
  assert.equal(updated.tempPasswordExpiresAt, null);
  assert.equal(updated.accountStatus, 'ACTIVE');
  assert.equal(await bcrypt.compare('NewStrongPassword@2027', updated.passwordHash), true);
});

test('5. Resend credentials resets temp password and forces password change again; deactivate disables account', async () => {
  const internship = await Internship.findOne({});
  const resendRes = await supertest(app)
    .post(`/api/internships/${internship._id}/resend-credentials`)
    .set('Cookie', adminCookie)
    .set('X-HireFlow-Portal', 'main')
    .send({ temporaryPassword: 'ResetTemp@123' });

  assert.equal(resendRes.status, 200);

  const afterReset = await User.findById(internship.internUserId).select('+passwordHash');
  assert.equal(afterReset.mustChangePassword, true);
  assert.equal(afterReset.accountStatus, 'PASSWORD_CHANGE_REQUIRED');
  assert.equal(await bcrypt.compare('ResetTemp@123', afterReset.passwordHash), true);

  const deactivateRes = await supertest(app)
    .patch(`/api/internships/${internship._id}/deactivate-account`)
    .set('Cookie', adminCookie)
    .set('X-HireFlow-Portal', 'main');

  assert.equal(deactivateRes.status, 200);
  const afterDeactivate = await User.findById(internship.internUserId);
  assert.equal(afterDeactivate.isActive, false);
  assert.equal(afterDeactivate.accountStatus, 'INACTIVE');
});

test('6. Expired temporary password is rejected on login', async () => {
  const expiredHash = await bcrypt.hash('ExpiredTemp@123', 10);
  await User.create({
    name: 'Expired Intern',
    email: 'expired.intern@test.example',
    passwordHash: expiredHash,
    role: 'intern',
    isActive: true,
    mustChangePassword: true,
    accountStatus: 'PASSWORD_CHANGE_REQUIRED',
    tempPasswordExpiresAt: new Date(Date.now() - 60 * 1000),
  });

  const res = await supertest(app)
    .post('/api/auth/login')
    .send({
      email: 'expired.intern@test.example',
      password: 'ExpiredTemp@123',
      portalRole: 'intern',
    });

  assert.equal(res.status, 401);
  assert.match(res.body.message, /expired/i);
});
