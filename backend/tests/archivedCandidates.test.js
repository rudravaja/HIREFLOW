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
import { Candidate } from '../src/models/Candidate.js';
import { Interview } from '../src/models/Interview.js';
import { Feedback } from '../src/models/Feedback.js';
import { InternshipPosition } from '../src/models/InternshipPosition.js';
import { Internship } from '../src/models/Internship.js';
import { Employee } from '../src/models/Employee.js';
import { SchedulingLock } from '../src/models/SchedulingLock.js';
import { generateTokens } from '../src/middleware/auth.js';

let mongod;
let adminAgent;
let recruiterAgent;
let deptId;
let jobId;
let interviewerId;

const authCookie = (user) => {
  const { accessToken } = generateTokens(user, 'main');
  return `mainAccessToken=${accessToken}`;
};

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Candidate.init();

  const hash = await bcrypt.hash('Test@1234', 10);
  const [admin, recruiter, interviewer] = await User.insertMany([
    { name: 'Admin User', email: 'admin@test.example', passwordHash: hash, role: 'admin', isActive: true },
    { name: 'Recruiter User', email: 'recruiter@test.example', passwordHash: hash, role: 'recruiter', isActive: true },
    { name: 'Interviewer User', email: 'interviewer@test.example', passwordHash: hash, role: 'interviewer', isActive: true },
  ]);
  interviewerId = interviewer._id;

  const dept = await Department.create({ name: 'Engineering', code: 'ENG', isActive: true });
  deptId = dept._id;
  const job = await Job.create({
    title: 'Backend Engineer',
    slug: 'backend-engineer',
    description: 'Node.js role',
    departmentId: deptId,
    employmentType: 'Full-time',
    location: 'Hybrid',
    openings: 2,
    status: 'open',
    createdBy: admin._id,
  });
  jobId = job._id;

  adminAgent = supertest(app);
  recruiterAgent = supertest(app);
  adminAgent.cookie = authCookie(admin);
  recruiterAgent.cookie = authCookie(recruiter);
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('Archive, list archived, view details, restore, duplicate prevention, and admin authorization', async () => {
  const cand = await Candidate.create({
    candidateCode: 'CAN-2001',
    fullName: 'Alice Candidate',
    email: 'alice@test.example',
    phone: '9000000099',
    jobId,
    departmentId: deptId,
    stage: 'Interview',
    notes: 'Strong backend portfolio',
  });

  const interview = await Interview.create({
    candidateId: cand._id,
    jobId,
    departmentId: deptId,
    interviewerId,
    roundName: 'Technical Round',
    scheduledAt: new Date(Date.now() + 86400_000),
    endAt: new Date(Date.now() + 86400_000 + 1800_000),
    status: 'scheduled',
    createdBy: interviewerId,
  });

  // Recruiter cannot archive
  const recArchive = await recruiterAgent
    .delete(`/api/candidates/${cand._id}`)
    .set('Cookie', recruiterAgent.cookie);
  assert.equal(recArchive.status, 403);

  // Admin archives candidate
  const archRes = await adminAgent
    .delete(`/api/candidates/${cand._id}`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(archRes.status, 200);
  assert.equal(archRes.body.data.isArchived, true);

  // Active list excludes archived, counts reflect 0 active / 1 archived
  const activeList = await adminAgent
    .get('/api/candidates')
    .set('Cookie', adminAgent.cookie);
  assert.equal(activeList.status, 200);
  assert.equal(activeList.body.data.length, 0);
  assert.deepEqual(activeList.body.meta.counts, { active: 0, archived: 1 });

  // Archived list includes archived candidate
  const archivedList = await adminAgent
    .get('/api/candidates?archived=true')
    .set('Cookie', adminAgent.cookie);
  assert.equal(archivedList.status, 200);
  assert.equal(archivedList.body.data.length, 1);
  assert.equal(archivedList.body.data[0].fullName, 'Alice Candidate');
  assert.deepEqual(archivedList.body.meta.counts, { active: 0, archived: 1 });

  // Dashboard active KPI excludes archived candidate
  const dashRes = await adminAgent
    .get('/api/dashboard')
    .set('Cookie', adminAgent.cookie);
  assert.equal(dashRes.status, 200);
  assert.equal(dashRes.body.data.kpis.totalCandidates.value, 0);

  // Archived candidate details & history remain accessible
  const detailRes = await adminAgent
    .get(`/api/candidates/${cand._id}`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.body.data.candidate.isArchived, true);
  assert.equal(detailRes.body.data.candidate.notes, 'Strong backend portfolio');
  assert.equal(detailRes.body.data.interviews.length, 1);
  assert.equal(String(detailRes.body.data.interviews[0]._id), String(interview._id));

  // Recruiter cannot restore
  const recRestore = await recruiterAgent
    .patch(`/api/candidates/${cand._id}/restore`)
    .set('Cookie', recruiterAgent.cookie);
  assert.equal(recRestore.status, 403);

  // Restore succeeds when no duplicate active candidate exists
  const restoreRes = await adminAgent
    .patch(`/api/candidates/${cand._id}/restore`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(restoreRes.status, 200);
  assert.equal(restoreRes.body.data.isArchived, false);

  const activeAfterRestore = await adminAgent
    .get('/api/candidates')
    .set('Cookie', adminAgent.cookie);
  assert.equal(activeAfterRestore.body.data.length, 1);
  assert.deepEqual(activeAfterRestore.body.meta.counts, { active: 1, archived: 0 });
  assert.equal(await Candidate.countDocuments({ email: 'alice@test.example', jobId }), 1);

  // Re-archive, then create a new active candidate with same email + jobId -> restore must be blocked (409)
  const reArchive = await adminAgent
    .delete(`/api/candidates/${cand._id}`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(reArchive.status, 200);

  await Candidate.create({
    candidateCode: 'CAN-2002',
    fullName: 'Alice Reapplied',
    email: 'alice@test.example',
    phone: '9000000099',
    jobId,
    departmentId: deptId,
    stage: 'Applied',
  });

  const dupRestore = await adminAgent
    .patch(`/api/candidates/${cand._id}/restore`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(dupRestore.status, 409);
  assert.match(dupRestore.body.message, /already exists/i);

  // Archived record remains archived
  const stillArchived = await Candidate.findById(cand._id).lean();
  assert.equal(stillArchived.isArchived, true);
});

test('Strict Candidate Data Protection covers all history types, API bypass attempts, and locks', async () => {
  const PROTECTED_MSG =
    'This candidate has internship or employee history and cannot be permanently deleted. You can archive or unarchive this candidate instead.';
  const INTERVIEW_MSG =
    'This candidate has interview or feedback history and cannot be permanently deleted to preserve historical records. You can archive or unarchive this candidate instead.';

  const pos = await InternshipPosition.create({
    title: 'QA Intern',
    departmentId: deptId,
    isActive: true,
  });

  // 1. Active candidate without any history -> can be permanently deleted
  const noHist = await Candidate.create({
    candidateCode: 'CAN-4001',
    fullName: 'No History',
    email: 'nohist4@test.example',
    phone: '9000000401',
    jobId,
    departmentId: deptId,
    stage: 'Applied',
  });
  const listNoHist = await adminAgent
    .get('/api/candidates?search=CAN-4001')
    .set('Cookie', adminAgent.cookie);
  assert.equal(listNoHist.body.data[0].hasProtectedHistory, false);
  assert.equal(listNoHist.body.data[0].hasInterviewHistory, false);
  assert.equal(listNoHist.body.data[0].canPermanentlyDelete, true);

  const delNoHist = await adminAgent
    .delete(`/api/candidates/${noHist._id}?permanent=true`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(delNoHist.status, 200);
  assert.equal(await Candidate.findById(noHist._id), null);

  // 2. Active candidate with internship history -> blocked (400, exact message)
  const withIntern = await Candidate.create({
    candidateCode: 'CAN-4002',
    fullName: 'Intern History',
    email: 'intern4@test.example',
    phone: '9000000402',
    jobId,
    departmentId: deptId,
    stage: 'Hired',
  });
  const internship = await Internship.create({
    internshipCode: 'INT-4002',
    candidateId: withIntern._id,
    departmentId: deptId,
    positionId: pos._id,
    startDate: new Date(),
    endDate: new Date(Date.now() + 90 * 86400_000),
    status: 'Active',
  });
  const listIntern = await adminAgent
    .get('/api/candidates?search=CAN-4002')
    .set('Cookie', adminAgent.cookie);
  assert.equal(listIntern.body.data[0].hasProtectedHistory, true);
  assert.equal(listIntern.body.data[0].canPermanentlyDelete, false);

  const delIntern = await adminAgent
    .delete(`/api/candidates/${withIntern._id}?permanent=true`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(delIntern.status, 400);
  assert.equal(delIntern.body.message, PROTECTED_MSG);
  assert.ok(await Internship.findById(internship._id));

  // 3. Active candidate with employee history -> blocked (400, exact message)
  const withEmp = await Candidate.create({
    candidateCode: 'CAN-4003',
    fullName: 'Employee History',
    email: 'emp4@test.example',
    phone: '9000000403',
    jobId,
    departmentId: deptId,
    stage: 'Hired',
  });
  const employee = await Employee.create({
    employeeCode: 'EMP-4003',
    candidateId: withEmp._id,
    fullName: 'Employee History',
    email: 'emp4@test.example',
    phone: '9000000403',
    departmentId: deptId,
    designation: 'Backend Engineer',
    joiningDate: new Date(),
    employmentType: 'Full-time',
    status: 'Active',
  });
  const delEmp = await adminAgent
    .delete(`/api/candidates/${withEmp._id}?permanent=true`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(delEmp.status, 400);
  assert.equal(delEmp.body.message, PROTECTED_MSG);
  assert.ok(await Employee.findById(employee._id));

  // 4. Archived candidate with internship history -> still blocked
  await adminAgent.delete(`/api/candidates/${withIntern._id}`).set('Cookie', adminAgent.cookie);
  const delArchIntern = await adminAgent
    .delete(`/api/candidates/${withIntern._id}?permanent=true`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(delArchIntern.status, 400);
  assert.equal(delArchIntern.body.message, PROTECTED_MSG);
  assert.ok(await Internship.findById(internship._id));

  // 5. Archived candidate with employee history -> still blocked
  await adminAgent.delete(`/api/candidates/${withEmp._id}`).set('Cookie', adminAgent.cookie);
  const delArchEmp = await adminAgent
    .delete(`/api/candidates/${withEmp._id}?permanent=true`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(delArchEmp.status, 400);
  assert.equal(delArchEmp.body.message, PROTECTED_MSG);
  assert.ok(await Employee.findById(employee._id));

  // 6. Rejected & archived candidate with interview/feedback history (NO internship/employee) -> delete allowed & cleans up orphaned records
  const withInt = await Candidate.create({
    candidateCode: 'CAN-4004',
    fullName: 'Rejected Intern Applicant',
    email: 'int4@test.example',
    phone: '9000000404',
    jobId,
    departmentId: deptId,
    stage: 'Rejected',
    isArchived: true,
  });
  const interview = await Interview.create({
    candidateId: withInt._id,
    jobId,
    departmentId: deptId,
    interviewerId,
    roundName: 'Technical Round',
    scheduledAt: new Date(Date.now() + 86400_000),
    endAt: new Date(Date.now() + 86400_000 + 1800_000),
    status: 'scheduled',
    createdBy: interviewerId,
  });
  const feedback = await Feedback.create({
    interviewId: interview._id,
    candidateId: withInt._id,
    interviewerId,
    ratings: {
      technicalKnowledge: 4,
      communication: 4,
      problemSolving: 4,
      practicalSkills: 4,
      overallPerformance: 4,
    },
    recommendation: 'No Hire',
    notes: 'Not a fit',
  });
  const listWithInt = await adminAgent
    .get('/api/candidates?archived=true&search=CAN-4004')
    .set('Cookie', adminAgent.cookie);
  assert.equal(listWithInt.body.data[0].hasProtectedHistory, false);
  assert.equal(listWithInt.body.data[0].hasInterviewHistory, true);
  assert.equal(listWithInt.body.data[0].canPermanentlyDelete, true);

  const delWithInt = await adminAgent
    .delete(`/api/candidates/${withInt._id}?permanent=true`)
    .set('Cookie', adminAgent.cookie);
  assert.equal(delWithInt.status, 200);
  assert.equal(await Candidate.findById(withInt._id), null);
  assert.equal(await Interview.findById(interview._id), null);
  assert.equal(await Feedback.findById(feedback._id), null);

  // 7. Unauthorized user (recruiter) cannot permanently delete
  const recDel = await recruiterAgent
    .delete(`/api/candidates/${withIntern._id}?permanent=true`)
    .set('Cookie', recruiterAgent.cookie);
  assert.equal(recDel.status, 403);

  // 8. Verify scheduling locks were cleanly released
  assert.equal(await SchedulingLock.countDocuments(), 0);
});
