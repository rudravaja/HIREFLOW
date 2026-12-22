import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { User } from '../src/models/User.js';

let mongod;
let adminAgent;
let recruiterAgent;
let interviewerAgent;

let deptId;
let jobId;
let candidateId;
let interviewerId;
let interviewId;
let positionId;
let internshipId;
let employeeId;

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const [adminHash, recruiterHash, interviewerHash] = await Promise.all([
    bcrypt.hash('Admin@123', 10),
    bcrypt.hash('Recruiter@123', 10),
    bcrypt.hash('Interviewer@123', 10),
  ]);

  const [, , interviewer] = await User.insertMany([
    { name: 'Admin User', email: 'admin@test.local', passwordHash: adminHash, role: 'admin' },
    { name: 'Recruiter User', email: 'recruiter@test.local', passwordHash: recruiterHash, role: 'recruiter' },
    { name: 'Interviewer User', email: 'interviewer@test.local', passwordHash: interviewerHash, role: 'interviewer' },
  ]);
  interviewerId = interviewer._id.toString();

  adminAgent = request.agent(app);
  recruiterAgent = request.agent(app);
  interviewerAgent = request.agent(app);
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('1. Health check & authentication for all 3 roles', async () => {
  const health = await request(app).get('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.success, true);

  const aLogin = await adminAgent
    .post('/api/auth/login')
    .send({ email: 'admin@test.local', password: 'Admin@123' });
  assert.equal(aLogin.status, 200);
  assert.equal(aLogin.body.data.user.role, 'admin');

  const rLogin = await recruiterAgent
    .post('/api/auth/login')
    .send({ email: 'recruiter@test.local', password: 'Recruiter@123' });
  assert.equal(rLogin.status, 200);
  assert.equal(rLogin.body.data.user.role, 'recruiter');

  const iLogin = await interviewerAgent
    .post('/api/auth/login')
    .send({ email: 'interviewer@test.local', password: 'Interviewer@123' });
  assert.equal(iLogin.status, 200);
  assert.equal(iLogin.body.data.user.role, 'interviewer');
});

test('2. RBAC enforcement on restricted endpoints', async () => {
  const recUsers = await recruiterAgent.get('/api/users');
  assert.equal(recUsers.status, 403);

  const intUsers = await interviewerAgent.get('/api/users');
  assert.equal(intUsers.status, 403);

  const intSettings = await interviewerAgent.get('/api/settings');
  assert.equal(intSettings.status, 403);

  const recSettings = await recruiterAgent.get('/api/settings');
  assert.equal(recSettings.status, 403);
});

test('3. Department & Job creation (Admin only)', async () => {
  const deptRes = await adminAgent
    .post('/api/departments')
    .send({ name: 'Engineering', code: 'ENG', description: 'Product Engineering' });
  assert.equal(deptRes.status, 201);
  deptId = deptRes.body.data._id;

  const recDeptFail = await recruiterAgent
    .post('/api/departments')
    .send({ name: 'Ops', code: 'OPS' });
  assert.equal(recDeptFail.status, 403);

  const jobRes = await adminAgent.post('/api/jobs').send({
    title: 'MERN Stack Intern',
    departmentId: deptId,
    description: 'Build full stack features in React and Node.js',
    employmentType: 'Internship',
    openings: 2,
  });
  assert.equal(jobRes.status, 201);
  jobId = jobRes.body.data._id;
});

test('4. Candidate creation, duplicate email+jobId guard, and Interviewer isolation', async () => {
  const candRes = await recruiterAgent.post('/api/candidates').send({
    fullName: 'Rahul Verma',
    email: 'RAHUL@Example.com',
    phone: '+91 9998887776',
    departmentId: deptId,
    jobId,
    skills: 'React, Node.js',
  });
  assert.equal(candRes.status, 201);
  assert.equal(candRes.body.data.email, 'rahul@example.com');
  candidateId = candRes.body.data._id;

  // Duplicate normalized email + jobId must fail with 409
  const dupRes = await recruiterAgent.post('/api/candidates').send({
    fullName: 'Rahul Verma',
    email: 'rahul@example.com',
    phone: '+91 9998887776',
    departmentId: deptId,
    jobId,
  });
  assert.equal(dupRes.status, 409);

  // Interviewer cannot create candidates
  const intCreateFail = await interviewerAgent.post('/api/candidates').send({
    fullName: 'Test',
    email: 't@t.com',
    phone: '12345678',
    departmentId: deptId,
    jobId,
  });
  assert.equal(intCreateFail.status, 403);

  // Interviewer sees 0 candidates before assignment
  const intListBefore = await interviewerAgent.get('/api/candidates');
  assert.equal(intListBefore.status, 200);
  assert.equal(intListBefore.body.data.length, 0);
});

test('5. Interview scheduling, conflict check, and Interviewer feedback', async () => {
  const start = new Date(Date.now() + 3600_000).toISOString();
  const end = new Date(Date.now() + 7200_000).toISOString();

  const intRes = await recruiterAgent.post('/api/interviews').send({
    candidateId,
    jobId,
    interviewerId,
    roundName: 'Technical Round',
    scheduledAt: start,
    endAt: end,
    meetingPlatform: 'Google Meet',
  });
  assert.equal(intRes.status, 201);
  interviewId = intRes.body.data.interview._id;

  // Conflict check returns 409 for overlapping slot
  const conflictRes = await recruiterAgent.post('/api/interviews').send({
    candidateId,
    jobId,
    interviewerId,
    roundName: 'HR Round',
    scheduledAt: start,
    endAt: end,
  });
  assert.equal(conflictRes.status, 409);

  // Now interviewer can see the assigned candidate
  const intListAfter = await interviewerAgent.get('/api/candidates');
  assert.equal(intListAfter.status, 200);
  assert.equal(intListAfter.body.data.length, 1);

  // Interviewer cannot change candidate stage
  const stageFail = await interviewerAgent
    .patch(`/api/candidates/${candidateId}/stage`)
    .send({ stage: 'Offer' });
  assert.equal(stageFail.status, 403);

  // Assigned interviewer submits feedback
  const fbRes = await interviewerAgent.post('/api/feedback').send({
    interviewId,
    ratings: {
      technicalKnowledge: 5,
      communication: 4,
      problemSolving: 5,
      practicalSkills: 5,
      overallPerformance: 5,
    },
    recommendation: 'Strong Hire',
    notes: 'Great candidate',
  });
  assert.equal(fbRes.status, 201);
});

test('6. Internship creation, completion, conversion to Employee & Onboarding', async () => {
  const posRes = await adminAgent.post('/api/internship-positions').send({
    title: 'MERN Stack Developer Intern',
    departmentId: deptId,
  });
  assert.equal(posRes.status, 201);
  positionId = posRes.body.data._id;

  const internRes = await adminAgent.post('/api/internships').send({
    candidateId,
    departmentId: deptId,
    positionId,
    mentorId: interviewerId,
    startDate: new Date().toISOString(),
    endDate: new Date(Date.now() + 30 * 86400_000).toISOString(),
    duration: '1 Month',
    stipend: 15000,
    workMode: 'Hybrid',
    status: 'Active',
  });
  assert.equal(internRes.status, 201);
  internshipId = internRes.body.data._id;

  // Convert intern to employee
  const convRes = await adminAgent.post(`/api/internships/${internshipId}/convert`).send({
    departmentId: deptId,
    designation: 'Junior Software Engineer',
    employmentType: 'Full-time',
    joiningDate: new Date().toISOString(),
    salary: 500000,
    offerStatus: 'Accepted',
  });
  assert.equal(convRes.status, 201);
  employeeId = convRes.body.data.employee._id;
  assert.equal(convRes.body.data.onboarding.checklist.length, 10);

  // Complete first onboarding task
  const taskRes = await adminAgent.patch(`/api/onboardings/${employeeId}/tasks`).send({
    key: 'personal_details_verified',
    completed: true,
  });
  assert.equal(taskRes.status, 200);
  assert.equal(taskRes.body.data.progress, 10);
  assert.equal(taskRes.body.data.status, 'In Progress');

  // Dashboard & Reports return real DB metrics
  const dashRes = await adminAgent.get('/api/dashboard');
  assert.equal(dashRes.status, 200);
  assert.equal(dashRes.body.data.kpis.totalCandidates.value, 1);
  assert.equal(dashRes.body.data.kpis.totalEmployees.value, 1);

  const repRes = await adminAgent.get('/api/reports');
  assert.equal(repRes.status, 200);
  assert.equal(repRes.body.data.rates.interviewSuccessRate, 100);
});
