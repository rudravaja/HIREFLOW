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
import { SchedulingLock } from '../src/models/SchedulingLock.js';
import { generateTokens } from '../src/middleware/auth.js';

let mongod;
let recruiterAgent;
let adminAgent;
let johnny;
let sarah;
let candA;
let candB;
let candDhula;
let jobId;
let deptId;

// Build future IST timestamps on a safe future date so past-date checks always pass.
const futureDateIST = (dayOffset, hh, mm) => {
  const base = new Date();
  base.setUTCDate(base.getUTCDate() + 10 + dayOffset);
  const y = base.getUTCFullYear();
  const m = String(base.getUTCMonth() + 1).padStart(2, '0');
  const d = String(base.getUTCDate()).padStart(2, '0');
  return new Date(`${y}-${m}-${d}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+05:30`).toISOString();
};

const authCookie = (user) => {
  const { accessToken } = generateTokens(user, 'main');
  return `accessToken=${accessToken}`;
};

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Interview.init();
  await SchedulingLock.init();

  const hash = await bcrypt.hash('Test@1234', 10);
  const [admin, recruiter, intJohnny, intSarah] = await User.insertMany([
    { name: 'Admin User', email: 'admin@test.example', passwordHash: hash, role: 'admin', isActive: true },
    { name: 'Recruiter User', email: 'recruiter@test.example', passwordHash: hash, role: 'recruiter', isActive: true },
    { name: 'Johnny', email: 'johnny@test.example', passwordHash: hash, role: 'interviewer', isActive: true },
    { name: 'Sarah', email: 'sarah@test.example', passwordHash: hash, role: 'interviewer', isActive: true },
  ]);
  johnny = intJohnny;
  sarah = intSarah;

  const dept = await Department.create({ name: 'Engineering', code: 'ENG', isActive: true });
  deptId = dept._id;
  const job = await Job.create({
    title: 'Software Engineer',
    slug: 'software-engineer',
    description: 'Full-stack software engineering role',
    departmentId: deptId,
    employmentType: 'Full-time',
    location: 'Hybrid',
    openings: 2,
    status: 'open',
    createdBy: admin._id,
  });
  jobId = job._id;

  const [a, b, dhula] = await Candidate.insertMany([
    {
      candidateCode: 'CAN-0001',
      fullName: 'Candidate A',
      email: 'a@test.example',
      phone: '9000000001',
      jobId,
      departmentId: deptId,
      stage: 'Shortlisted',
    },
    {
      candidateCode: 'CAN-0002',
      fullName: 'Candidate B',
      email: 'b@test.example',
      phone: '9000000002',
      jobId,
      departmentId: deptId,
      stage: 'Shortlisted',
    },
    {
      candidateCode: 'CAN-0003',
      fullName: 'Dhula',
      email: 'dhula@test.example',
      phone: '9000000003',
      jobId,
      departmentId: deptId,
      stage: 'Shortlisted',
    },
  ]);
  candA = a;
  candB = b;
  candDhula = dhula;

  recruiterAgent = supertest(app);
  adminAgent = supertest(app);
  recruiterAgent.cookie = authCookie(recruiter);
  adminAgent.cookie = authCookie(admin);
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

const postInterview = (agent, body) =>
  agent.post('/api/interviews').set('Cookie', agent.cookie).send(body);

const patchInterview = (agent, id, body) =>
  agent.patch(`/api/interviews/${id}`).set('Cookie', agent.cookie).send(body);

const checkConflict = (agent, query) => {
  const qs = new URLSearchParams(query).toString();
  return agent.get(`/api/interviews/check-conflict?${qs}`).set('Cookie', agent.cookie);
};

test('1. Same interviewer, same time -> Block (409)', async () => {
  const start = futureDateIST(1, 10, 0);
  const end = futureDateIST(1, 10, 30);

  const first = await postInterview(recruiterAgent, {
    candidateId: String(candA._id),
    interviewerId: String(johnny._id),
    roundName: 'Technical Round',
    scheduledAt: start,
    endAt: end,
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(first.status, 201);

  const dup = await postInterview(recruiterAgent, {
    candidateId: String(candB._id),
    interviewerId: String(johnny._id),
    roundName: 'HR Round',
    scheduledAt: start,
    endAt: end,
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.data.conflictType, 'interviewer');
  assert.match(dup.body.message, /Johnny is already scheduled for another interview from 10:00 AM to 10:30 AM/);
});

test('2. Same interviewer, partially overlapping time -> Block (409)', async () => {
  const res = await postInterview(recruiterAgent, {
    candidateId: String(candB._id),
    interviewerId: String(johnny._id),
    roundName: 'Technical Round',
    scheduledAt: futureDateIST(1, 10, 15),
    endAt: futureDateIST(1, 10, 45),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(res.status, 409);
  assert.equal(res.body.data.conflictType, 'interviewer');
});

test('3. Completely contained overlap & different duration -> Block (409)', async () => {
  const res = await postInterview(recruiterAgent, {
    candidateId: String(candB._id),
    interviewerId: String(johnny._id),
    roundName: 'Managerial Round',
    scheduledAt: futureDateIST(1, 9, 45),
    endAt: futureDateIST(1, 11, 0),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(res.status, 409);
  assert.equal(res.body.data.conflictType, 'interviewer');
});

test('4. Same interviewer, ignoreConflict bypass is rejected (409)', async () => {
  const res = await postInterview(recruiterAgent, {
    candidateId: String(candB._id),
    interviewerId: String(johnny._id),
    roundName: 'Technical Round',
    scheduledAt: futureDateIST(1, 10, 0),
    endAt: futureDateIST(1, 10, 30),
    ignoreConflict: true,
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(res.status, 409);
});

test('5. Same candidate, different interviewer, overlapping time -> Block (409)', async () => {
  const first = await postInterview(recruiterAgent, {
    candidateId: String(candDhula._id),
    interviewerId: String(johnny._id),
    roundName: 'Technical Round',
    scheduledAt: futureDateIST(1, 11, 0),
    endAt: futureDateIST(1, 11, 30),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(first.status, 201);

  const conflict = await postInterview(recruiterAgent, {
    candidateId: String(candDhula._id),
    interviewerId: String(sarah._id),
    roundName: 'HR Round',
    scheduledAt: futureDateIST(1, 11, 15),
    endAt: futureDateIST(1, 11, 45),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.data.conflictType, 'candidate');
  assert.match(
    conflict.body.message,
    /This candidate already has another interview scheduled from 11:00 AM to 11:30 AM/
  );
});

test('6. Both interviewer and candidate conflict -> Block (409, conflictType: both)', async () => {
  const both = await postInterview(recruiterAgent, {
    candidateId: String(candDhula._id),
    interviewerId: String(johnny._id),
    roundName: 'Final Round',
    scheduledAt: futureDateIST(1, 11, 10),
    endAt: futureDateIST(1, 11, 40),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(both.status, 409);
  assert.equal(both.body.data.conflictType, 'both');
  assert.equal(
    both.body.message,
    'Scheduling conflict detected. The selected interviewer and candidate already have overlapping interviews.'
  );
});

test('7. Different interviewer and different candidate same time -> Allow (201)', async () => {
  const res = await postInterview(recruiterAgent, {
    candidateId: String(candB._id),
    interviewerId: String(sarah._id),
    roundName: 'Technical Round',
    scheduledAt: futureDateIST(1, 10, 0),
    endAt: futureDateIST(1, 10, 30),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(res.status, 201);
});

test('8. Same interviewer, back-to-back interviews (10:30–11:00) -> Allow (201)', async () => {
  const res = await postInterview(recruiterAgent, {
    candidateId: String(candB._id),
    interviewerId: String(johnny._id),
    roundName: 'Practical Round',
    scheduledAt: futureDateIST(1, 10, 30),
    endAt: futureDateIST(1, 11, 0),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(res.status, 201);
});

test('9. Same candidate, back-to-back interviews (11:30–12:00) -> Allow (201)', async () => {
  const res = await postInterview(recruiterAgent, {
    candidateId: String(candDhula._id),
    interviewerId: String(sarah._id),
    roundName: 'Managerial Round',
    scheduledAt: futureDateIST(1, 11, 30),
    endAt: futureDateIST(1, 12, 0),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(res.status, 201);
});

test('10. Different dates same time -> Allow (201)', async () => {
  const res = await postInterview(recruiterAgent, {
    candidateId: String(candA._id),
    interviewerId: String(johnny._id),
    roundName: 'Final Round',
    scheduledAt: futureDateIST(2, 10, 0),
    endAt: futureDateIST(2, 10, 30),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(res.status, 201);
});

test('11. Cancelled and completed interviews do not block new bookings', async () => {
  const cancelledSlot = await postInterview(recruiterAgent, {
    candidateId: String(candA._id),
    interviewerId: String(sarah._id),
    roundName: 'HR Round',
    scheduledAt: futureDateIST(3, 14, 0),
    endAt: futureDateIST(3, 14, 30),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(cancelledSlot.status, 201);
  const cancelRes = await patchInterview(recruiterAgent, cancelledSlot.body.data.interview._id, {
    status: 'cancelled',
  });
  assert.equal(cancelRes.status, 200);

  const rebookCancelled = await postInterview(recruiterAgent, {
    candidateId: String(candA._id),
    interviewerId: String(sarah._id),
    roundName: 'HR Round',
    scheduledAt: futureDateIST(3, 14, 0),
    endAt: futureDateIST(3, 14, 30),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(rebookCancelled.status, 201);

  const completedSlot = await postInterview(recruiterAgent, {
    candidateId: String(candB._id),
    interviewerId: String(johnny._id),
    roundName: 'HR Round',
    scheduledAt: futureDateIST(3, 15, 0),
    endAt: futureDateIST(3, 15, 30),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(completedSlot.status, 201);
  await patchInterview(recruiterAgent, completedSlot.body.data.interview._id, { status: 'completed' });

  const rebookCompleted = await postInterview(recruiterAgent, {
    candidateId: String(candB._id),
    interviewerId: String(johnny._id),
    roundName: 'Technical Round',
    scheduledAt: futureDateIST(3, 15, 0),
    endAt: futureDateIST(3, 15, 30),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(rebookCompleted.status, 201);
});

test('12. Editing without changing time allows save; rescheduling or reassigning into occupied slot blocks (409)', async () => {
  const int1 = await postInterview(recruiterAgent, {
    candidateId: String(candA._id),
    interviewerId: String(johnny._id),
    roundName: 'Technical Round',
    scheduledAt: futureDateIST(4, 10, 0),
    endAt: futureDateIST(4, 10, 30),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(int1.status, 201);
  const id1 = int1.body.data.interview._id;

  const int2 = await postInterview(recruiterAgent, {
    candidateId: String(candB._id),
    interviewerId: String(sarah._id),
    roundName: 'HR Round',
    scheduledAt: futureDateIST(4, 10, 0),
    endAt: futureDateIST(4, 10, 30),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(int2.status, 201);
  const id2 = int2.body.data.interview._id;

  const int3 = await postInterview(recruiterAgent, {
    candidateId: String(candDhula._id),
    interviewerId: String(johnny._id),
    roundName: 'Managerial Round',
    scheduledAt: futureDateIST(4, 11, 0),
    endAt: futureDateIST(4, 11, 30),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(int3.status, 201);
  const id3 = int3.body.data.interview._id;

  // Editing int1 without changing time should NOT conflict with itself
  const selfEdit = await patchInterview(recruiterAgent, id1, {
    notes: 'Updated notes only',
    scheduledAt: futureDateIST(4, 10, 0),
    endAt: futureDateIST(4, 10, 30),
  });
  assert.equal(selfEdit.status, 200);

  // Check-conflict with excludeInterviewId ignores self
  const checkSelf = await checkConflict(recruiterAgent, {
    interviewerId: String(johnny._id),
    candidateId: String(candA._id),
    scheduledAt: futureDateIST(4, 10, 0),
    endAt: futureDateIST(4, 10, 30),
    excludeInterviewId: id1,
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(checkSelf.status, 200);
  assert.equal(checkSelf.body.data.hasConflict, false);

  // Changing interviewer on int2 to Johnny (who is busy 10:00–10:30) -> Block
  const swapInterviewer = await patchInterview(recruiterAgent, id2, {
    interviewerId: String(johnny._id),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(swapInterviewer.status, 409);
  assert.equal(swapInterviewer.body.data.conflictType, 'interviewer');

  // Changing candidate on int2 to Candidate A (who is busy 10:00–10:30) -> Block
  const swapCandidate = await patchInterview(recruiterAgent, id2, {
    candidateId: String(candA._id),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(swapCandidate.status, 409);
  assert.equal(swapCandidate.body.data.conflictType, 'candidate');

  // Rescheduling int3 into occupied 10:15–10:45 slot -> Block
  const rescheduleConflict = await patchInterview(recruiterAgent, id3, {
    scheduledAt: futureDateIST(4, 10, 15),
    endAt: futureDateIST(4, 10, 45),
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(rescheduleConflict.status, 409);
  assert.equal(rescheduleConflict.body.data.conflictType, 'interviewer');

  // Ensure endAt <= startAt when sending only one timestamp is rejected
  const invalidEnd = await patchInterview(recruiterAgent, id3, {
    endAt: futureDateIST(4, 10, 30),
  });
  assert.equal(invalidEnd.status, 400);
});

test('13. Two simultaneous conflicting bookings (same interviewer) -> Only one succeeds', async () => {
  const start = futureDateIST(5, 16, 0);
  const end = futureDateIST(5, 16, 30);

  const [r1, r2] = await Promise.all([
    postInterview(recruiterAgent, {
      candidateId: String(candA._id),
      interviewerId: String(johnny._id),
      roundName: 'Technical Round',
      scheduledAt: start,
      endAt: end,
      timeZone: 'Asia/Kolkata',
    }),
    postInterview(adminAgent, {
      candidateId: String(candB._id),
      interviewerId: String(johnny._id),
      roundName: 'HR Round',
      scheduledAt: start,
      endAt: end,
      timeZone: 'Asia/Kolkata',
    }),
  ]);

  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [201, 409]);

  const persistedCount = await Interview.countDocuments({
    interviewerId: johnny._id,
    status: 'scheduled',
    scheduledAt: new Date(start),
  });
  assert.equal(persistedCount, 1);

  // Verify locks were cleanly released
  const remainingLocks = await SchedulingLock.countDocuments();
  assert.equal(remainingLocks, 0);
});

test('14. Two simultaneous conflicting bookings (same candidate, different interviewers) -> Only one succeeds', async () => {
  const start1 = futureDateIST(6, 12, 0);
  const end1 = futureDateIST(6, 12, 30);
  const start2 = futureDateIST(6, 12, 15);
  const end2 = futureDateIST(6, 12, 45);

  const [r1, r2] = await Promise.all([
    postInterview(recruiterAgent, {
      candidateId: String(candDhula._id),
      interviewerId: String(johnny._id),
      roundName: 'Technical Round',
      scheduledAt: start1,
      endAt: end1,
      timeZone: 'Asia/Kolkata',
    }),
    postInterview(adminAgent, {
      candidateId: String(candDhula._id),
      interviewerId: String(sarah._id),
      roundName: 'HR Round',
      scheduledAt: start2,
      endAt: end2,
      timeZone: 'Asia/Kolkata',
    }),
  ]);

  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [201, 409]);

  const persistedCount = await Interview.countDocuments({
    candidateId: candDhula._id,
    status: 'scheduled',
    scheduledAt: { $gte: new Date(start1), $lt: new Date(end2) },
  });
  assert.equal(persistedCount, 1);

  const remainingLocks = await SchedulingLock.countDocuments();
  assert.equal(remainingLocks, 0);
});
