import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { Department } from '../src/models/Department.js';
import { Job } from '../src/models/Job.js';
import { InternshipPosition } from '../src/models/InternshipPosition.js';
import { Candidate } from '../src/models/Candidate.js';
import { Internship } from '../src/models/Internship.js';
import { InternTask } from '../src/models/InternTask.js';
import { DailyWorkLog } from '../src/models/DailyWorkLog.js';
import { generateTokens } from '../src/middleware/auth.js';

let mongod;
let guideCookie;
let dualMentorUser;
let dualMentorCookie;
let internUser;
let internCookie;
let internship;
let otherInternship;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const hash = await bcrypt.hash('Audit@1234', 10);
  const guideUser = await User.create({
    name: 'Audit Guide',
    email: 'guide.audit@validorg.com',
    passwordHash: hash,
    role: 'guide',
    roles: ['guide'],
    isActive: true,
  });
  dualMentorUser = await User.create({
    name: 'Dual Mentor',
    email: 'dual.mentor@validorg.com',
    passwordHash: hash,
    role: 'recruiter',
    roles: ['recruiter', 'mentor'],
    isActive: true,
  });
  internUser = await User.create({
    name: 'Audit Intern',
    email: 'intern.audit@validorg.com',
    passwordHash: hash,
    role: 'intern',
    roles: ['intern'],
    isActive: true,
  });

  const dept = await Department.create({ name: 'Audit Eng', code: 'AEN', isActive: true });
  const job = await Job.create({
    title: 'Intern Role',
    slug: 'audit-intern-role',
    departmentId: dept._id,
    employmentType: 'Internship',
    description: 'Test role',
    status: 'open',
    createdBy: guideUser._id,
  });
  const pos = await InternshipPosition.create({ title: 'Audit Intern Pos', departmentId: dept._id });
  const cand = await Candidate.create({
    candidateCode: 'CAN-9001',
    fullName: 'Audit Intern',
    email: 'intern.audit@validorg.com',
    phone: '9999999991',
    jobId: job._id,
    departmentId: dept._id,
    stage: 'Hired',
  });
  const cand2 = await Candidate.create({
    candidateCode: 'CAN-9002',
    fullName: 'Other Intern',
    email: 'other.intern@validorg.com',
    phone: '9999999992',
    jobId: job._id,
    departmentId: dept._id,
    stage: 'Hired',
  });

  internship = await Internship.create({
    internshipCode: 'INT-9001',
    candidateId: cand._id,
    internUserId: internUser._id,
    departmentId: dept._id,
    positionId: pos._id,
    mentorId: dualMentorUser._id,
    startDate: new Date('2026-12-01'),
    endDate: new Date('2027-03-01'),
    status: 'Active',
  });

  otherInternship = await Internship.create({
    internshipCode: 'INT-9002',
    candidateId: cand2._id,
    departmentId: dept._id,
    positionId: pos._id,
    mentorId: guideUser._id, // NOT assigned to dualMentorUser
    startDate: new Date('2026-12-01'),
    endDate: new Date('2027-03-01'),
    status: 'Active',
  });

  const gt = generateTokens(guideUser, 'intern_portal').accessToken;
  const mt = generateTokens(dualMentorUser, 'intern_portal').accessToken;
  const it = generateTokens(internUser, 'intern_portal').accessToken;

  guideCookie = `guideAccessToken=${gt}`;
  dualMentorCookie = `mentorAccessToken=${mt}`;
  internCookie = `internAccessToken=${it}`;
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('1. SSRF protection blocks untrusted hosts in attachment proxy', async () => {
  const res = await request(app)
    .get('/api/intern-portal/attachments/view?url=http://169.254.169.254/latest/meta-data/')
    .set('Cookie', internCookie)
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('X-HireFlow-Role', 'intern');
  assert.equal(res.status, 403);
});

test('2. Dual-role mentor (primary recruiter, secondary mentor) appears in listMentors', async () => {
  const res = await request(app)
    .get('/api/intern-portal/mentors')
    .set('Cookie', guideCookie)
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('X-HireFlow-Role', 'guide');
  assert.equal(res.status, 200);
  const found = (res.body?.data?.mentors || []).some(
    (m) => String(m._id) === String(dualMentorUser._id)
  );
  assert.equal(found, true);
});

test('3. Mentor cannot read private intern Draft daily logs via ?status=Draft', async () => {
  await DailyWorkLog.create({
    internshipId: internship._id,
    internId: internUser._id,
    mentorId: dualMentorUser._id,
    reportDate: '2026-12-30',
    workSummary: 'Private draft notes',
    status: 'Draft',
  });

  const res = await request(app)
    .get('/api/intern-portal/daily-logs?status=Draft')
    .set('Cookie', dualMentorCookie)
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('X-HireFlow-Role', 'mentor');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 0);
});

test('4. Intern cannot mass-assign protected fields (status=Reviewed, mentorComment, mentorId) on updateDailyLog', async () => {
  const log = await DailyWorkLog.create({
    internshipId: internship._id,
    internId: internUser._id,
    mentorId: dualMentorUser._id,
    reportDate: '2026-12-29',
    workSummary: 'Initial draft',
    status: 'Draft',
  });

  const res = await request(app)
    .patch(`/api/intern-portal/daily-logs/${log._id}`)
    .set('Cookie', internCookie)
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('X-HireFlow-Role', 'intern')
    .send({
      workSummary: 'Updated draft summary',
      status: 'Reviewed',
      mentorComment: 'Self-approved fake comment',
      mentorId: internUser._id.toString(),
    });
  assert.equal(res.status, 200);

  const refreshed = await DailyWorkLog.findById(log._id).lean();
  assert.equal(refreshed.workSummary, 'Updated draft summary');
  assert.equal(refreshed.status, 'Draft');
  assert.notEqual(refreshed.mentorComment, 'Self-approved fake comment');
  assert.equal(String(refreshed.mentorId), String(dualMentorUser._id));
});

test('5. Approved/Completed tasks cannot be resubmitted by intern', async () => {
  const task = await InternTask.create({
    taskCode: 'TSK-9001',
    title: 'Completed Task',
    description: 'Done',
    status: 'Approved',
    internshipId: internship._id,
    internId: internUser._id,
    mentorId: dualMentorUser._id,
    departmentId: internship.departmentId,
    createdBy: dualMentorUser._id,
    startDate: new Date('2026-12-01'),
    dueDate: new Date('2026-12-31'),
  });

  const res = await request(app)
    .post(`/api/intern-portal/tasks/${task._id}/submit`)
    .set('Cookie', internCookie)
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('X-HireFlow-Role', 'intern')
    .field('completionDescription', 'Trying to overwrite approved task');
  assert.equal(res.status, 400);
});

test('6. Bulk createTask pre-validates all target internships atomically before creating any task', async () => {
  const beforeCount = await InternTask.countDocuments();
  const res = await request(app)
    .post('/api/intern-portal/tasks')
    .set('Cookie', dualMentorCookie)
    .set('X-HireFlow-Portal', 'intern_portal')
    .set('X-HireFlow-Role', 'mentor')
    .field('title', 'Bulk Test')
    .field('description', 'Should not partially succeed')
    .field('startDate', '2026-12-30')
    .field('dueDate', '2027-01-05')
    .field('internshipIds', internship._id.toString())
    .field('internshipIds', otherInternship._id.toString());

  assert.equal(res.status, 403);
  const afterCount = await InternTask.countDocuments();
  assert.equal(afterCount, beforeCount);
});
