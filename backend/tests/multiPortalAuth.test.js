import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import supertest from 'supertest';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import {
  generateTokens,
  parseDurationToMs,
  PORTAL_COOKIES,
} from '../src/middleware/auth.js';

let mongod;
let admin;
let mentor;
let guide;
let intern;

const parseSetCookies = (setCookieHeaders = []) => {
  const map = {};
  for (const header of setCookieHeaders) {
    const [pair] = header.split(';');
    const idx = pair.indexOf('=');
    const name = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    map[name] = value;
  }
  return map;
};

const toCookieHeader = (cookieObj) =>
  Object.entries(cookieObj)
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const hash = await bcrypt.hash('Test@1234', 10);
  [admin, mentor, guide, intern] = await User.insertMany([
    { name: 'Admin', email: 'admin@test.example', passwordHash: hash, role: 'admin', isActive: true },
    { name: 'Mentor', email: 'mentor@test.example', passwordHash: hash, role: 'mentor', isActive: true },
    { name: 'Guide', email: 'guide@test.example', passwordHash: hash, role: 'guide', isActive: true },
    { name: 'Intern', email: 'intern@test.example', passwordHash: hash, role: 'intern', isActive: true },
  ]);
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('1. parseDurationToMs parses JWT expiry durations accurately', () => {
  assert.equal(parseDurationToMs('15m', 1000), 15 * 60 * 1000);
  assert.equal(parseDurationToMs('7d', 1000), 7 * 24 * 60 * 60 * 1000);
  assert.equal(parseDurationToMs('2h', 1000), 2 * 60 * 60 * 1000);
  assert.equal(parseDurationToMs('45s', 1000), 45 * 1000);
  assert.equal(parseDurationToMs('500ms', 1000), 500);
  assert.equal(parseDurationToMs(60, 1000), 60 * 1000);
  assert.equal(parseDurationToMs('invalid', 9999), 9999);
});

test('2. Simultaneous Main Admin + Mentor/Guide/Intern sessions stay isolated in one browser jar', async () => {
  const adminTokens = generateTokens(admin, 'main');
  const mentorTokens = generateTokens(mentor, 'intern_portal');
  const guideTokens = generateTokens(guide, 'intern_portal');
  const internTokens = generateTokens(intern, 'intern_portal');

  // Shared browser cookie jar containing BOTH portal sessions simultaneously
  const combinedJar = {
    [PORTAL_COOKIES.main.access]: adminTokens.accessToken,
    [PORTAL_COOKIES.main.refresh]: adminTokens.refreshToken,
    [PORTAL_COOKIES.intern_portal.access]: mentorTokens.accessToken,
    [PORTAL_COOKIES.intern_portal.refresh]: mentorTokens.refreshToken,
  };
  const cookieHeader = toCookieHeader(combinedJar);

  // Main Admin /auth/me returns Admin
  const mainMe = await supertest(app)
    .get('/api/auth/me')
    .set('X-HireFlow-Portal', 'main')
    .set('Cookie', cookieHeader);
  assert.equal(mainMe.status, 200);
  assert.equal(mainMe.body.data.user.role, 'admin');
  assert.equal(mainMe.body.data.user.portal, 'main');

  // Intern Portal /auth/me returns Mentor
  const mentorMe = await supertest(app)
    .get('/api/auth/me')
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('Cookie', cookieHeader);
  assert.equal(mentorMe.status, 200);
  assert.equal(mentorMe.body.data.user.role, 'mentor');
  assert.equal(mentorMe.body.data.user.portal, 'intern_portal');

  // Same check for Guide and Intern
  const guideHeader = toCookieHeader({
    ...combinedJar,
    [PORTAL_COOKIES.intern_portal.access]: guideTokens.accessToken,
    [PORTAL_COOKIES.intern_portal.refresh]: guideTokens.refreshToken,
  });
  const guideMe = await supertest(app)
    .get('/api/auth/me')
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('Cookie', guideHeader);
  assert.equal(guideMe.status, 200);
  assert.equal(guideMe.body.data.user.role, 'guide');

  const internHeader = toCookieHeader({
    ...combinedJar,
    [PORTAL_COOKIES.intern_portal.access]: internTokens.accessToken,
    [PORTAL_COOKIES.intern_portal.refresh]: internTokens.refreshToken,
  });
  const internMe = await supertest(app)
    .get('/api/auth/me')
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('Cookie', internHeader);
  assert.equal(internMe.status, 200);
  assert.equal(internMe.body.data.user.role, 'intern');

  // Direct cross-portal API access stays blocked
  const mainTryIntern = await supertest(app)
    .get('/api/intern-portal/intern/dashboard')
    .set('X-HireFlow-Portal', 'main')
    .set('Cookie', cookieHeader);
  assert.equal(mainTryIntern.status, 403);

  const internTryMain = await supertest(app)
    .get('/api/candidates')
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('Cookie', cookieHeader);
  assert.equal(internTryMain.status, 403);
});

test('3. Expired access token refreshes cleanly for its own portal only; clears legacy cookies', async () => {
  const expiredAdminAccess = jwt.sign(
    { sub: admin._id.toString(), role: 'admin', portal: 'main' },
    env.jwtAccessSecret,
    { expiresIn: '-10s' }
  );
  const adminTokens = generateTokens(admin, 'main');
  const mentorTokens = generateTokens(mentor, 'intern_portal');

  const jar = {
    [PORTAL_COOKIES.main.access]: expiredAdminAccess,
    [PORTAL_COOKIES.main.refresh]: adminTokens.refreshToken,
    [PORTAL_COOKIES.intern_portal.access]: mentorTokens.accessToken,
    [PORTAL_COOKIES.intern_portal.refresh]: mentorTokens.refreshToken,
    accessToken: 'legacy_token',
    refreshToken: 'legacy_refresh',
  };

  // Accessing /auth/me with expired main access token returns 401
  const expiredRes = await supertest(app)
    .get('/api/auth/me')
    .set('X-HireFlow-Portal', 'main')
    .set('Cookie', toCookieHeader(jar));
  assert.equal(expiredRes.status, 401);

  // Refresh for main issues ONLY mainAccessToken / mainRefreshToken and clears legacy cookies
  const refreshRes = await supertest(app)
    .post('/api/auth/refresh')
    .set('X-HireFlow-Portal', 'main')
    .set('Cookie', toCookieHeader(jar))
    .send({ portal: 'main' });
  assert.equal(refreshRes.status, 200);
  assert.equal(refreshRes.body.data.user.role, 'admin');

  const setMap = parseSetCookies(refreshRes.headers['set-cookie']);
  assert.ok(setMap[PORTAL_COOKIES.main.access]);
  assert.ok(setMap[PORTAL_COOKIES.main.refresh]);
  assert.equal(setMap[PORTAL_COOKIES.intern_portal.access], undefined);
  assert.equal(setMap[PORTAL_COOKIES.intern_portal.refresh], undefined);
  // Legacy cookies are explicitly cleared (empty value)
  assert.equal(setMap.accessToken, '');
  assert.equal(setMap.refreshToken, '');
});

test('4. Cross-portal refresh token rejected and portal-specific logout isolates sessions', async () => {
  const adminTokens = generateTokens(admin, 'main');
  const mentorTokens = generateTokens(mentor, 'intern_portal');

  // Sending mentor refresh token inside mainRefreshToken for main portal must fail (401)
  const crossRefresh = await supertest(app)
    .post('/api/auth/refresh')
    .set('X-HireFlow-Portal', 'main')
    .set('Cookie', `${PORTAL_COOKIES.main.refresh}=${mentorTokens.refreshToken}`)
    .send({ portal: 'main' });
  assert.equal(crossRefresh.status, 401);

  // Logging out of intern_portal clears ONLY intern cookies
  const internLogout = await supertest(app)
    .post('/api/auth/logout')
    .set('X-HireFlow-Portal', 'intern_portal')
    .set(
      'Cookie',
      toCookieHeader({
        [PORTAL_COOKIES.main.access]: adminTokens.accessToken,
        [PORTAL_COOKIES.main.refresh]: adminTokens.refreshToken,
        [PORTAL_COOKIES.intern_portal.access]: mentorTokens.accessToken,
        [PORTAL_COOKIES.intern_portal.refresh]: mentorTokens.refreshToken,
      })
    )
    .send({ portal: 'intern_portal' });
  assert.equal(internLogout.status, 200);
  const internLogoutCookies = parseSetCookies(internLogout.headers['set-cookie']);
  assert.equal(internLogoutCookies[PORTAL_COOKIES.intern_portal.access], '');
  assert.equal(internLogoutCookies[PORTAL_COOKIES.intern_portal.refresh], '');
  assert.equal(internLogoutCookies[PORTAL_COOKIES.main.access], undefined);
  assert.equal(internLogoutCookies[PORTAL_COOKIES.main.refresh], undefined);

  // Logging out of main clears ONLY main cookies
  const mainLogout = await supertest(app)
    .post('/api/auth/logout')
    .set('X-HireFlow-Portal', 'main')
    .send({ portal: 'main' });
  assert.equal(mainLogout.status, 200);
  const mainLogoutCookies = parseSetCookies(mainLogout.headers['set-cookie']);
  assert.equal(mainLogoutCookies[PORTAL_COOKIES.main.access], '');
  assert.equal(mainLogoutCookies[PORTAL_COOKIES.main.refresh], '');
  assert.equal(mainLogoutCookies[PORTAL_COOKIES.intern_portal.access], undefined);
  assert.equal(mainLogoutCookies[PORTAL_COOKIES.intern_portal.refresh], undefined);
});
