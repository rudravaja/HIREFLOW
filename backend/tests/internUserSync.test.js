import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import supertest from 'supertest';

import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { Department } from '../src/models/Department.js';
import { Job } from '../src/models/Job.js';
import { InternshipPosition } from '../src/models/InternshipPosition.js';
import { Candidate } from '../src/models/Candidate.js';
import { Internship } from '../src/models/Internship.js';
import { InternTask } from '../src/models/InternTask.js';
import { DailyWorkLog } from '../src/models/DailyWorkLog.js';
import { TaskSubmission } from '../src/models/TaskSubmission.js';
import { generateTokens } from '../src/middleware/auth.js';

let mongod;
let adminAgent;
let deptId;
let posId;
let jobId;
let mentorId;

const authCookie = (user, portal = 'main') => {
  const { accessToken } = generateTokens(user, portal);
  const cookieName = portal === 'intern_portal' ? 'internAccessToken' : 'mainAccessToken';
  return `${cookieName}=${accessToken}`;
};

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const hash = await bcrypt.hash('Test@1234', 10);
  const [admin, mentor] = await User.insertMany([
    { name: 'Admin User', email: 'admin@test.example', passwordHash: hash, role: 'admin', isActive: true },
    { name: 'Mentor User', email: 'mentor@test.example', passwordHash: hash, role: 'mentor', isActive: true },
  ]);
  mentorId = mentor._id;

  const dept = await Department.create({ name: 'Engineering', code: 'ENG', isActive: true });
  deptId = dept._id;
  const pos = await InternshipPosition.create({ title: 'React Intern', departmentId: deptId, isActive: true });
  posId = pos._id;
  const job = await Job.create({
    title: 'React Intern',
    slug: 'react-intern',
    description: 'React internship',
    departmentId: deptId,
    employmentType: 'Internship',
    location: 'Hybrid',
    openings: 2,
    status: 'open',
    createdBy: admin._id,
  });
  jobId = job._id;

  adminAgent = supertest(app);
  adminAgent.cookie = authCookie(admin, 'main');
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('Intern deletion from Intern Management deactivates linked User, blocks login, updates counts, and preserves history', async () => {
  const cand = await Candidate.create({
    candidateCode: 'CAN-1001',
    fullName: 'Intern One',
    email: 'intern1@test.example',
    phone: '9000000011',
    jobId,
    departmentId: deptId,
    stage: 'Offer',
  });

  const tempPassword = 'InternTempPassword@123';
  // 1. Create internship (auto-creates linked intern User)
  const createRes = await adminAgent
    .post('/api/internships')
    .set('Cookie', adminAgent.cookie)
    .send({
      candidateId: String(cand._id),
      departmentId: String(deptId),
      positionId: String(posId),
      mentorId: String(mentorId),
      startDate: new Date().toISOString(),
      endDate: new Date(Date.now() + 90 * 86400_000).toISOString(),
      duration: '3 Months',
      workMode: 'Hybrid',
      status: 'Active',
      temporaryPassword: tempPassword,
    });
  assert.equal(createRes.status, 201);
  const internshipId = createRes.body.data._id;
  const internUserId =
    createRes.body.data.internUserId?._id || createRes.body.data.internUserId;
  assert.ok(internUserId);
  assert.equal(JSON.stringify(createRes.body).includes(tempPassword), false);

  // 2. Verify intern appears in both Intern Management and User Management
  const listInternsBefore = await adminAgent
    .get('/api/internships')
    .set('Cookie', adminAgent.cookie);
  assert.equal(listInternsBefore.status, 200);
  assert.equal(listInternsBefore.body.data.length, 1);

  const listUsersBefore = await adminAgent
    .get('/api/users?includeInterns=true')
    .set('Cookie', adminAgent.cookie);
  assert.equal(listUsersBefore.status, 200);
  assert.equal(listUsersBefore.body.meta.summary.totalUsers, 3);
  assert.equal(listUsersBefore.body.meta.summary.activeUsers, 3);
  assert.equal(listUsersBefore.body.meta.summary.inactiveUsers, 0);

  // Create historical records linked to this intern
  const task = await InternTask.create({
    taskCode: 'TSK-1001',
    internshipId,
    internUserId,
    mentorId,
    departmentId: deptId,
    title: 'Build UI Component',
    description: 'Create reusable table',
    startDate: new Date(),
    dueDate: new Date(Date.now() + 7 * 86400_000),
    status: 'In Progress',
    createdBy: mentorId,
  });
  const log = await DailyWorkLog.create({
    internshipId,
    internId: internUserId,
    mentorId,
    reportDate: '2026-12-28',
    workSummary: 'Worked on UI component',
    timeSpentHours: 6,
    status: 'Submitted',
  });
  const sub = await TaskSubmission.create({
    taskId: task._id,
    internshipId,
    internId: internUserId,
    version: 1,
    completionDescription: 'Initial PR',
    reviewStatus: 'Pending Review',
  });

  // 3. Remove intern from Intern Management
  const delRes = await adminAgent
    .delete(`/api/internships/${internshipId}`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(delRes.status, 200);
  assert.equal(delRes.body.data.userDeactivated, true);

  // 4. Verify linked User account is now Inactive & counts updated accurately
  const internUser = await User.findById(internUserId).lean();
  assert.equal(internUser.isActive, false);

  const listUsersAfter = await adminAgent
    .get('/api/users?includeInterns=true')
    .set('Cookie', adminAgent.cookie);
  assert.equal(listUsersAfter.status, 200);
  assert.equal(listUsersAfter.body.meta.summary.totalUsers, 3);
  assert.equal(listUsersAfter.body.meta.summary.activeUsers, 2);
  assert.equal(listUsersAfter.body.meta.summary.inactiveUsers, 1);

  const listInternsAfter = await adminAgent
    .get('/api/internships')
    .set('Cookie', adminAgent.cookie);
  assert.equal(listInternsAfter.status, 200);
  assert.equal(listInternsAfter.body.data.length, 0);

  // 5. Try logging in with deactivated intern credentials -> 403 denied
  const loginFail = await supertest(app).post('/api/auth/login').send({
    email: 'intern1@test.example',
    password: tempPassword,
    portal: 'intern_portal',
    portalRole: 'intern',
  });
  assert.equal(loginFail.status, 403);
  assert.match(loginFail.body.message, /deactivated/i);

  // Existing session token for deactivated intern is also rejected (403)
  const sessionFail = await supertest(app)
    .get('/api/intern-portal/intern/dashboard')
    .set('Cookie', authCookie(internUser, 'intern_portal'));
  assert.equal(sessionFail.status, 403);

  // 6. Verify historical tasks, logs, submissions, and mentor relationship are preserved
  const preservedInternship = await Internship.findById(internshipId).lean();
  assert.equal(preservedInternship.status, 'Discontinued');
  assert.equal(String(preservedInternship.mentorId), String(mentorId));
  assert.ok(await InternTask.exists({ _id: task._id }));
  assert.ok(await DailyWorkLog.exists({ _id: log._id }));
  assert.ok(await TaskSubmission.exists({ _id: sub._id }));
});

test('Terminating an active internship also deactivates linked intern User', async () => {
  const cand = await Candidate.create({
    candidateCode: 'CAN-1002',
    fullName: 'Intern Two',
    email: 'intern2@test.example',
    phone: '9000000022',
    jobId,
    departmentId: deptId,
    stage: 'Offer',
  });

  const createRes = await adminAgent
    .post('/api/internships')
    .set('Cookie', adminAgent.cookie)
    .send({
      candidateId: String(cand._id),
      departmentId: String(deptId),
      positionId: String(posId),
      mentorId: String(mentorId),
      startDate: new Date().toISOString(),
      endDate: new Date(Date.now() + 90 * 86400_000).toISOString(),
      duration: '3 Months',
      workMode: 'Remote',
      status: 'Active',
    });
  assert.equal(createRes.status, 201);
  const internshipId = createRes.body.data._id;
  const internUserId = createRes.body.data.internUserId;

  const termRes = await adminAgent
    .post(`/api/internships/${internshipId}/completion`)
    .set('Cookie', adminAgent.cookie)
    .send({
      action: 'terminate',
      terminationReason: 'Policy violation',
      remarks: 'Immediate termination',
    });
  assert.equal(termRes.status, 200);

  const internUser = await User.findById(internUserId).lean();
  assert.equal(internUser.isActive, false);
});

test('Deleting an intern directly from User Management safely deactivates User and discontinues active Internship', async () => {
  const cand = await Candidate.create({
    candidateCode: 'CAN-1003',
    fullName: 'Intern Three',
    email: 'intern3@test.example',
    phone: '9000000033',
    jobId,
    departmentId: deptId,
    stage: 'Offer',
  });

  const createRes = await adminAgent
    .post('/api/internships')
    .set('Cookie', adminAgent.cookie)
    .send({
      candidateId: String(cand._id),
      departmentId: String(deptId),
      positionId: String(posId),
      mentorId: String(mentorId),
      startDate: new Date().toISOString(),
      endDate: new Date(Date.now() + 90 * 86400_000).toISOString(),
      duration: '3 Months',
      workMode: 'Onsite',
      status: 'Active',
    });
  assert.equal(createRes.status, 201);
  const internshipId = createRes.body.data._id;
  const internUserId =
    createRes.body.data.internUserId?._id || createRes.body.data.internUserId;

  const delUserRes = await adminAgent
    .delete(`/api/users/${internUserId}`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(delUserRes.status, 200);
  assert.equal(delUserRes.body.data.deactivated, true);

  const internUser = await User.findById(internUserId).lean();
  assert.equal(internUser.isActive, false);

  const internship = await Internship.findById(internshipId).lean();
  assert.equal(internship.status, 'Discontinued');
});
