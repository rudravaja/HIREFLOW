import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import supertest from 'supertest';

import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { generateTokens, PORTAL_COOKIES, ROLE_COOKIES } from '../src/middleware/auth.js';

let mongod;
let admin;
let recruiter;
let adminCookie;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const adminHash = await bcrypt.hash('Admin@1234', 10);
  const recruiterHash = await bcrypt.hash('Recruiter@1234', 10);

  admin = await User.create({
    name: 'HR Admin',
    email: 'admin@roles.example',
    passwordHash: adminHash,
    role: 'admin',
    roles: ['admin'],
    isActive: true,
    accountStatus: 'ACTIVE',
  });

  recruiter = await User.create({
    name: 'Rita Recruiter',
    email: 'rita@roles.example',
    passwordHash: recruiterHash,
    role: 'recruiter',
    roles: ['recruiter'],
    isActive: true,
    accountStatus: 'ACTIVE',
  });

  const tokens = generateTokens(admin, 'main');
  adminCookie = `${PORTAL_COOKIES.main.access}=${tokens.accessToken}`;
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('1. Upgrading existing Recruiter to Mentor keeps single account, same password, and adds mentor role', async () => {
  const beforeHash = (await User.findById(recruiter._id).select('+passwordHash')).passwordHash;

  const res = await supertest(app)
    .post('/api/users/provision-role')
    .set('Cookie', adminCookie)
    .set('X-HireFlow-Portal', 'main')
    .send({ email: 'rita@roles.example', roleToGrant: 'mentor' });

  assert.equal(res.status, 200);
  assert.equal(res.body.data.upgraded, true);
  assert.deepEqual(res.body.data.user.roles.sort(), ['mentor', 'recruiter']);

  const count = await User.countDocuments({ email: 'rita@roles.example' });
  assert.equal(count, 1);

  const afterUser = await User.findById(recruiter._id).select('+passwordHash');
  assert.equal(afterUser.passwordHash, beforeHash);
});

test('2. Upgraded dual-role user can access both Recruiter (main) and Mentor (intern_portal) APIs', async () => {
  const mainTokens = generateTokens(recruiter, 'main');
  const mentorTokens = generateTokens(recruiter, 'intern_portal');

  const mainMe = await supertest(app)
    .get('/api/auth/me')
    .set('X-HireFlow-Portal', 'main')
    .set('Cookie', `${PORTAL_COOKIES.main.access}=${mainTokens.accessToken}`);
  assert.equal(mainMe.status, 200);
  assert.deepEqual(mainMe.body.data.user.roles.sort(), ['mentor', 'recruiter']);

  const mentorDash = await supertest(app)
    .get('/api/intern-portal/mentor/dashboard')
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('X-HireFlow-Role', 'mentor')
    .set('Cookie', `${ROLE_COOKIES.mentor.access}=${mentorTokens.accessToken}`);
  assert.equal(mentorDash.status, 200);

  // Still cannot access guide-only endpoint
  const guideOnly = await supertest(app)
    .get('/api/intern-portal/mentors')
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('X-HireFlow-Role', 'mentor')
    .set('Cookie', `${ROLE_COOKIES.mentor.access}=${mentorTokens.accessToken}`);
  assert.equal(guideOnly.status, 403);
});

test('3. Provisioning new Mentor creates PENDING_ACTIVATION account with no plain-text password', async () => {
  const res = await supertest(app)
    .post('/api/users/provision-role')
    .set('Cookie', adminCookie)
    .set('X-HireFlow-Portal', 'main')
    .send({
      email: 'newmentor@roles.example',
      name: 'New Mentor',
      roleToGrant: 'mentor',
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.data.created, true);
  assert.equal(res.body.data.user.accountStatus, 'PENDING_ACTIVATION');
  assert.equal(JSON.stringify(res.body).includes('password'), false);

  const loginRes = await supertest(app)
    .post('/api/auth/login')
    .send({
      email: 'newmentor@roles.example',
      password: 'AnyPassword@123',
      portalRole: 'mentor',
    });
  assert.equal(loginRes.status, 403);
  assert.match(loginRes.body.message, /pending activation/i);
});

test('4. Activation token lets new Mentor set their own password once and activates account', async () => {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  const user = await User.findOne({ email: 'newmentor@roles.example' });
  user.activationTokenHash = tokenHash;
  user.activationTokenExpiresAt = new Date(Date.now() + 3600_000);
  await user.save();

  const checkRes = await supertest(app).get(`/api/auth/verify-activation-token?token=${rawToken}`);
  assert.equal(checkRes.status, 200);
  assert.equal(checkRes.body.data.email, 'newmentor@roles.example');

  const setRes = await supertest(app)
    .post('/api/auth/set-password')
    .send({ token: rawToken, password: 'ChosenPassword@2027' });
  assert.equal(setRes.status, 200);

  const updated = await User.findById(user._id).select('+passwordHash +activationTokenHash');
  assert.equal(updated.accountStatus, 'ACTIVE');
  assert.equal(updated.activationTokenHash, null);
  assert.equal(await bcrypt.compare('ChosenPassword@2027', updated.passwordHash), true);

  // Reusing the same token must fail
  const reuseRes = await supertest(app)
    .post('/api/auth/set-password')
    .send({ token: rawToken, password: 'AnotherPassword@2027' });
  assert.equal(reuseRes.status, 401);
});

test('5. Removing mentor role revokes mentor access while preserving recruiter account', async () => {
  const res = await supertest(app)
    .patch(`/api/users/${recruiter._id}/roles`)
    .set('Cookie', adminCookie)
    .set('X-HireFlow-Portal', 'main')
    .send({ roles: ['recruiter'] });

  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.roles, ['recruiter']);

  const mentorTokens = generateTokens(recruiter, 'intern_portal');
  const mentorDash = await supertest(app)
    .get('/api/intern-portal/mentor/dashboard')
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('X-HireFlow-Role', 'mentor')
    .set('Cookie', `${ROLE_COOKIES.mentor.access}=${mentorTokens.accessToken}`);
  assert.equal(mentorDash.status, 403);

  const stillExists = await User.findById(recruiter._id);
  assert.ok(stillExists);
  assert.equal(stillExists.isActive, true);
});

test('6. Admin cannot remove their own admin role', async () => {
  const res = await supertest(app)
    .patch(`/api/users/${admin._id}/roles`)
    .set('Cookie', adminCookie)
    .set('X-HireFlow-Portal', 'main')
    .send({ roles: ['recruiter'] });

  assert.equal(res.status, 400);
});
