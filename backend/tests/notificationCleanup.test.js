import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import supertest from 'supertest';

import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { Notification } from '../src/models/Notification.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { SchedulingLock } from '../src/models/SchedulingLock.js';
import { generateTokens, PORTAL_COOKIES } from '../src/middleware/auth.js';
import {
  CLEANUP_LOCK_ID,
  acquireCleanupLock,
  releaseCleanupLock,
  matchesCronInTimezone,
  runNotificationCleanup,
} from '../src/jobs/notificationCleanupJob.js';

const DAY_MS = 24 * 60 * 60 * 1000;

let mongod;
let user;
let userCookie;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const hash = await bcrypt.hash('Test@1234', 10);
  user = await User.create({
    name: 'Cleanup Tester',
    email: 'tester@cleanup.example',
    passwordHash: hash,
    role: 'admin',
    roles: ['admin'],
    isActive: true,
  });

  const tokens = generateTokens(user, 'main');
  userCookie = `${PORTAL_COOKIES.main.access}=${tokens.accessToken}`;
});

beforeEach(async () => {
  await Promise.all([
    Notification.deleteMany({}),
    ActivityLog.deleteMany({}),
    SchedulingLock.deleteMany({}),
  ]);
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('Test 1–5: Deletes read >90d, preserves recent read, unread, important, and missing readAt', async () => {
  const now = new Date('2026-12-29T02:00:00+05:30');

  const docs = await Notification.insertMany([
    {
      recipientId: user._id,
      title: 'Old Read 100d',
      message: 'Should delete',
      isRead: true,
      readAt: new Date(now.getTime() - 100 * DAY_MS),
    },
    {
      recipientId: user._id,
      title: 'Recent Read 30d',
      message: 'Should keep',
      isRead: true,
      readAt: new Date(now.getTime() - 30 * DAY_MS),
    },
    {
      recipientId: user._id,
      title: 'Old Unread 200d',
      message: 'Should keep forever',
      isRead: false,
      readAt: null,
      createdAt: new Date(now.getTime() - 200 * DAY_MS),
    },
    {
      recipientId: user._id,
      title: 'Important Read 120d',
      message: 'Protected important',
      isRead: true,
      isImportant: true,
      readAt: new Date(now.getTime() - 120 * DAY_MS),
    },
    {
      recipientId: user._id,
      title: 'Missing readAt',
      message: 'Should keep because readAt missing',
      isRead: true,
      readAt: null,
    },
  ]);

  const result = await runNotificationCleanup({ now, retentionDays: 90, batchSize: 500 });
  assert.equal(result.status, 'completed');
  assert.equal(result.deletedCount, 1);
  assert.equal(result.skippedMissingReadAtCount, 1);
  assert.equal(result.skippedImportantCount, 1);

  const remaining = await Notification.find({}).select('title').lean();
  const titles = remaining.map((r) => r.title).sort();
  assert.deepEqual(titles, [
    'Important Read 120d',
    'Missing readAt',
    'Old Unread 200d',
    'Recent Read 30d',
  ]);
  assert.equal(docs.length, 5);
});

test('Test 6 & 7: Mark as read sets readAt (without overwriting), mark as unread clears readAt', async () => {
  const n = await Notification.create({
    recipientId: user._id,
    title: 'Lifecycle Test',
    message: 'Unread -> Read -> Read again -> Unread',
    isRead: false,
    readAt: null,
  });

  // First mark as read
  const r1 = await supertest(app)
    .patch(`/api/notifications/${n._id}/read`)
    .set('Cookie', userCookie)
    .set('X-HireFlow-Portal', 'main');
  assert.equal(r1.status, 200);
  const firstReadAt = r1.body.data.notification.readAt;
  assert.ok(firstReadAt);

  // Mark as read again: original readAt must NOT be overwritten
  await new Promise((r) => setTimeout(r, 25));
  const r2 = await supertest(app)
    .patch(`/api/notifications/${n._id}/read`)
    .set('Cookie', userCookie)
    .set('X-HireFlow-Portal', 'main');
  assert.equal(r2.status, 200);
  assert.equal(r2.body.data.notification.readAt, firstReadAt);

  // Mark as unread: readAt cleared
  const r3 = await supertest(app)
    .patch(`/api/notifications/${n._id}/unread`)
    .set('Cookie', userCookie)
    .set('X-HireFlow-Portal', 'main');
  assert.equal(r3.status, 200);
  assert.equal(r3.body.data.notification.isRead, false);
  assert.equal(r3.body.data.notification.readAt, null);
});

test('Test 8: Exact 90-day boundary deletes >=90d and preserves <90d', async () => {
  const now = new Date('2026-12-29T02:00:00+05:30');
  await Notification.insertMany([
    {
      recipientId: user._id,
      title: 'Just before 90d',
      message: 'Keep',
      isRead: true,
      readAt: new Date(now.getTime() - 90 * DAY_MS + 1000),
    },
    {
      recipientId: user._id,
      title: 'Exactly 90d',
      message: 'Delete',
      isRead: true,
      readAt: new Date(now.getTime() - 90 * DAY_MS),
    },
    {
      recipientId: user._id,
      title: 'Just after 90d',
      message: 'Delete',
      isRead: true,
      readAt: new Date(now.getTime() - 90 * DAY_MS - 1000),
    },
  ]);

  const res = await runNotificationCleanup({ now, retentionDays: 90 });
  assert.equal(res.deletedCount, 2);

  const remaining = await Notification.find({}).select('title').lean();
  assert.deepEqual(
    remaining.map((r) => r.title),
    ['Just before 90d']
  );
});

test('Test 9: ActivityLog documents are completely untouched by cleanup', async () => {
  const now = new Date();
  await ActivityLog.create({
    actorId: user._id,
    actorName: user.name,
    actorRole: 'admin',
    action: 'TEST_AUDIT_EVENT',
    entityType: 'System',
    entityId: user._id,
  });
  await Notification.create({
    recipientId: user._id,
    title: 'Expired',
    message: 'Delete me',
    isRead: true,
    readAt: new Date(now.getTime() - 120 * DAY_MS),
  });

  const res = await runNotificationCleanup({ now, retentionDays: 90 });
  assert.equal(res.deletedCount, 1);
  assert.equal(await ActivityLog.countDocuments({}), 1);
});

test('Test 10: Distributed MongoDB lock prevents concurrent duplicate execution', async () => {
  const now = new Date();
  const [lockA, lockB] = await Promise.all([
    acquireCleanupLock({ lockId: CLEANUP_LOCK_ID, owner: 'instance-a', now }),
    acquireCleanupLock({ lockId: CLEANUP_LOCK_ID, owner: 'instance-b', now }),
  ]);

  const acquiredCount = [lockA.acquired, lockB.acquired].filter(Boolean).length;
  assert.equal(acquiredCount, 1);

  const winner = lockA.acquired ? 'instance-a' : 'instance-b';
  const loser = lockA.acquired ? 'instance-b' : 'instance-a';

  // Loser cannot release winner's lock
  assert.equal(await releaseCleanupLock({ lockId: CLEANUP_LOCK_ID, owner: loser }), false);
  // Winner releases cleanly
  assert.equal(await releaseCleanupLock({ lockId: CLEANUP_LOCK_ID, owner: winner }), true);
});

test('Test 11: Batch processing handles large collections smoothly', async () => {
  const now = new Date();
  const oldRead = Array.from({ length: 120 }, (_, i) => ({
    recipientId: user._id,
    title: `Old ${i}`,
    message: 'Eligible',
    isRead: true,
    readAt: new Date(now.getTime() - (91 + (i % 20)) * DAY_MS),
  }));
  const keepUnread = Array.from({ length: 30 }, (_, i) => ({
    recipientId: user._id,
    title: `Keep ${i}`,
    message: 'Unread',
    isRead: false,
    readAt: null,
  }));
  await Notification.insertMany([...oldRead, ...keepUnread]);

  const res = await runNotificationCleanup({ now, retentionDays: 90, batchSize: 50 });
  assert.equal(res.status, 'completed');
  assert.equal(res.deletedCount, 120);
  assert.equal(res.batchesProcessed, 3); // 50 + 50 + 20
  assert.equal(await Notification.countDocuments({}), 30);
});

test('Test 12: Partial batch failure stops safely and later run finishes remaining', async () => {
  const now = new Date();
  await Notification.insertMany(
    Array.from({ length: 10 }, (_, i) => ({
      recipientId: user._id,
      title: `Item ${i}`,
      message: 'Eligible',
      isRead: true,
      readAt: new Date(now.getTime() - 100 * DAY_MS),
    }))
  );

  const firstRun = await runNotificationCleanup({
    now,
    retentionDays: 90,
    batchSize: 4,
    onBeforeBatchDelete: async ({ batchNumber }) => {
      if (batchNumber === 2) throw new Error('Simulated batch failure');
    },
  });
  assert.equal(firstRun.status, 'failed');
  assert.equal(firstRun.deletedCount, 4);
  assert.equal(firstRun.batchesProcessed, 1);
  assert.equal(await Notification.countDocuments({}), 6);

  // Subsequent run resumes cleanly and removes the remaining 6
  const secondRun = await runNotificationCleanup({ now, retentionDays: 90, batchSize: 4 });
  assert.equal(secondRun.status, 'completed');
  assert.equal(secondRun.deletedCount, 6);
  assert.equal(await Notification.countDocuments({}), 0);
});

test('Test 13: Existing notification APIs (list, mark-all-read) & cron timezone matcher work', async () => {
  await Notification.insertMany([
    { recipientId: user._id, title: 'N1', message: 'm1', isRead: false },
    { recipientId: user._id, title: 'N2', message: 'm2', isRead: false },
  ]);

  const listRes = await supertest(app)
    .get('/api/notifications')
    .set('Cookie', userCookie)
    .set('X-HireFlow-Portal', 'main');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.data.unreadCount, 2);

  const markAllRes = await supertest(app)
    .post('/api/notifications/mark-all-read')
    .set('Cookie', userCookie)
    .set('X-HireFlow-Portal', 'main');
  assert.equal(markAllRes.status, 200);
  assert.equal(markAllRes.body.data.unreadCount, 0);

  const all = await Notification.find({ recipientId: user._id }).lean();
  assert.equal(all.every((n) => n.isRead && n.readAt instanceof Date), true);

  // Cron 0 2 * * * in Asia/Kolkata matches 02:00 IST (20:30 UTC previous day)
  const twoAmIst = new Date('2026-12-28T20:30:00Z');
  const threeAmIst = new Date('2026-12-28T21:30:00Z');
  assert.equal(matchesCronInTimezone(twoAmIst, '0 2 * * *', 'Asia/Kolkata'), true);
  assert.equal(matchesCronInTimezone(threeAmIst, '0 2 * * *', 'Asia/Kolkata'), false);
});
