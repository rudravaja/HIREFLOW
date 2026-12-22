import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Department } from '../models/Department.js';
import { Job } from '../models/Job.js';
import { Candidate } from '../models/Candidate.js';
import { Interview } from '../models/Interview.js';
import { Feedback } from '../models/Feedback.js';
import { InternshipPosition } from '../models/InternshipPosition.js';
import { Internship } from '../models/Internship.js';
import { Employee } from '../models/Employee.js';
import { Onboarding, DEFAULT_ONBOARDING_CHECKLIST } from '../models/Onboarding.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Notification } from '../models/Notification.js';
import { Setting } from '../models/Setting.js';
import { getNextCode } from '../models/Counter.js';

const seed = async () => {
  await connectDB();

  console.log('Seeding HireFlow database (idempotent sample data)...');

  // 1. Seed Users
  const existingAdmin = await User.findOne({ email: 'admin@hireflow.local' });
  if (existingAdmin) {
    console.log('Seed data already exists (admin@hireflow.local found). Skipping duplicate seed.');
    process.exit(0);
  }

  const [adminHash, recruiterHash, interviewerHash] = await Promise.all([
    bcrypt.hash('Admin@123', 12),
    bcrypt.hash('Recruiter@123', 12),
    bcrypt.hash('Interviewer@123', 12),
  ]);

  const [admin, recruiter, interviewer] = await User.insertMany([
    {
      name: 'Aarav Mehta (HR Admin)',
      email: 'admin@hireflow.local',
      passwordHash: adminHash,
      role: 'admin',
      designation: 'Head of People & HR',
      isActive: true,
    },
    {
      name: 'Priya Sharma',
      email: 'recruiter@hireflow.local',
      passwordHash: recruiterHash,
      role: 'recruiter',
      designation: 'Talent Acquisition Specialist',
      isActive: true,
    },
    {
      name: 'Rohan Verma',
      email: 'interviewer@hireflow.local',
      passwordHash: interviewerHash,
      role: 'interviewer',
      designation: 'Senior Engineering Lead',
      isActive: true,
    },
  ]);

  // 2. Seed Departments
  const departments = await Department.insertMany([
    { name: 'IT', code: 'IT', description: 'Software Engineering & IT Infrastructure', departmentHeadId: interviewer._id },
    { name: 'Digital Marketing', code: 'DM', description: 'SEO, Performance & Content Marketing' },
    { name: 'Graphic Design', code: 'GD', description: 'Brand, UI/UX & Visual Design' },
    { name: 'Human Resources', code: 'HR', description: 'Talent Acquisition & People Operations', departmentHeadId: admin._id },
    { name: 'Sales', code: 'SLS', description: 'B2B Sales & Account Management' },
    { name: 'Finance', code: 'FIN', description: 'Accounting, Payroll & Financial Planning' },
  ]);

  const deptByCode = Object.fromEntries(departments.map((d) => [d.code, d]));

  // 3. Seed Internship Positions
  const positions = await InternshipPosition.insertMany([
    { title: 'MERN Stack Developer Intern', departmentId: deptByCode.IT._id, description: 'Full-stack React, Node.js, MongoDB internship' },
    { title: 'Frontend React Intern', departmentId: deptByCode.IT._id, description: 'React, Tailwind CSS, UI engineering' },
    { title: 'SEO Intern', departmentId: deptByCode.DM._id, description: 'Search optimization and analytics' },
    { title: 'Graphic Designer Intern', departmentId: deptByCode.GD._id, description: 'Visual assets and brand design' },
    { title: 'HR Operations Intern', departmentId: deptByCode.HR._id, description: 'Recruitment coordination and onboarding support' },
  ]);

  // 4. Seed Jobs
  const jobs = await Job.insertMany([
    {
      title: 'MERN Stack Developer Intern',
      slug: 'mern-stack-developer-intern-seed1',
      departmentId: deptByCode.IT._id,
      description: 'Build production React and Express.js features alongside senior engineers.',
      responsibilities: ['Develop REST APIs', 'Build React UI components', 'Write unit tests'],
      requiredSkills: ['React', 'Node.js', 'MongoDB', 'Tailwind CSS'],
      experienceLevel: 'Fresher',
      employmentType: 'Internship',
      location: 'Hybrid',
      openings: 3,
      status: 'open',
      createdBy: admin._id,
    },
    {
      title: 'Full-Stack Software Engineer',
      slug: 'full-stack-software-engineer-seed2',
      departmentId: deptByCode.IT._id,
      description: 'Own end-to-end delivery of HireFlow enterprise SaaS modules.',
      responsibilities: ['Architect scalable APIs', 'Lead code reviews', 'Mentor interns'],
      requiredSkills: ['JavaScript', 'React', 'Node.js', 'MongoDB'],
      experienceLevel: 'Mid-Level',
      employmentType: 'Full-time',
      location: 'Onsite',
      openings: 2,
      status: 'open',
      createdBy: admin._id,
    },
    {
      title: 'SEO & Growth Intern',
      slug: 'seo-growth-intern-seed3',
      departmentId: deptByCode.DM._id,
      description: 'Support organic growth, keyword research, and campaign reporting.',
      responsibilities: ['On-page SEO audits', 'Content optimization', 'Analytics tracking'],
      requiredSkills: ['SEO', 'Google Analytics', 'Content Strategy'],
      experienceLevel: 'Fresher',
      employmentType: 'Internship',
      location: 'Remote',
      openings: 2,
      status: 'open',
      createdBy: admin._id,
    },
    {
      title: 'UI/UX & Graphic Designer',
      slug: 'ui-ux-graphic-designer-seed4',
      departmentId: deptByCode.GD._id,
      description: 'Design modern SaaS interfaces and marketing collaterals.',
      responsibilities: ['Create Figma prototypes', 'Design brand assets'],
      requiredSkills: ['Figma', 'Illustrator', 'Design Systems'],
      experienceLevel: 'Junior',
      employmentType: 'Full-time',
      location: 'Hybrid',
      openings: 1,
      status: 'open',
      createdBy: admin._id,
    },
  ]);

  // 5. Seed Sample Candidates
  const now = new Date();
  const daysAgo = (d) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
  const daysFromNow = (d) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  const c1Code = await getNextCode('CAN', 'candidate_code');
  const c2Code = await getNextCode('CAN', 'candidate_code');
  const c3Code = await getNextCode('CAN', 'candidate_code');
  const c4Code = await getNextCode('CAN', 'candidate_code');
  const c5Code = await getNextCode('CAN', 'candidate_code');

  const candidates = await Candidate.insertMany([
    {
      candidateCode: c1Code,
      fullName: 'Ananya Patel',
      email: 'ananya.patel@example.com',
      phone: '+91 9876543210',
      location: 'Bengaluru',
      departmentId: deptByCode.IT._id,
      jobId: jobs[0]._id,
      experienceLevel: 'Fresher',
      skills: ['React', 'Node.js', 'MongoDB', 'Tailwind CSS'],
      education: 'B.Tech Computer Science',
      stage: 'Hired',
      assignedRecruiterId: recruiter._id,
      appliedAt: daysAgo(45),
    },
    {
      candidateCode: c2Code,
      fullName: 'Kabir Singh',
      email: 'kabir.singh@example.com',
      phone: '+91 9876543211',
      location: 'Pune',
      departmentId: deptByCode.IT._id,
      jobId: jobs[1]._id,
      experienceLevel: 'Mid-Level',
      skills: ['JavaScript', 'React', 'Express', 'PostgreSQL'],
      education: 'B.E. Information Technology',
      stage: 'Interview',
      assignedRecruiterId: recruiter._id,
      appliedAt: daysAgo(7),
    },
    {
      candidateCode: c3Code,
      fullName: 'Sneha Nair',
      email: 'sneha.nair@example.com',
      phone: '+91 9876543212',
      location: 'Mumbai',
      departmentId: deptByCode.DM._id,
      jobId: jobs[2]._id,
      experienceLevel: 'Fresher',
      skills: ['SEO', 'Google Analytics', 'Copywriting'],
      education: 'BBA Marketing',
      stage: 'Hired',
      assignedRecruiterId: recruiter._id,
      appliedAt: daysAgo(20),
    },
    {
      candidateCode: c4Code,
      fullName: 'Vikram Joshi',
      email: 'vikram.joshi@example.com',
      phone: '+91 9876543213',
      location: 'Delhi',
      departmentId: deptByCode.GD._id,
      jobId: jobs[3]._id,
      experienceLevel: 'Junior',
      skills: ['Figma', 'Photoshop', 'Illustrator'],
      education: 'B.Des Visual Communication',
      stage: 'Screening',
      assignedRecruiterId: recruiter._id,
      appliedAt: daysAgo(3),
    },
    {
      candidateCode: c5Code,
      fullName: 'Meera Krishnan',
      email: 'meera.krishnan@example.com',
      phone: '+91 9876543214',
      location: 'Chennai',
      departmentId: deptByCode.IT._id,
      jobId: jobs[0]._id,
      experienceLevel: 'Fresher',
      skills: ['React', 'JavaScript', 'Git'],
      education: 'MCA',
      stage: 'Applied',
      assignedRecruiterId: recruiter._id,
      appliedAt: daysAgo(1),
    },
  ]);

  // 6. Seed Interviews & Feedback
  const upcomingStart = daysFromNow(1);
  upcomingStart.setHours(11, 0, 0, 0);
  const upcomingEnd = new Date(upcomingStart.getTime() + 45 * 60 * 1000);

  const pastStart = daysAgo(25);
  pastStart.setHours(14, 0, 0, 0);
  const pastEnd = new Date(pastStart.getTime() + 45 * 60 * 1000);

  const interviews = await Interview.insertMany([
    {
      candidateId: candidates[1]._id,
      jobId: jobs[1]._id,
      departmentId: deptByCode.IT._id,
      interviewerId: interviewer._id,
      roundName: 'Technical Round',
      scheduledAt: upcomingStart,
      endAt: upcomingEnd,
      meetingPlatform: 'Google Meet',
      meetingLink: 'https://meet.google.com/abc-defg-hij',
      notes: 'Focus on React state management and MongoDB indexing',
      status: 'scheduled',
      createdBy: recruiter._id,
    },
    {
      candidateId: candidates[0]._id,
      jobId: jobs[0]._id,
      departmentId: deptByCode.IT._id,
      interviewerId: interviewer._id,
      roundName: 'Practical Round',
      scheduledAt: pastStart,
      endAt: pastEnd,
      meetingPlatform: 'Zoom',
      status: 'completed',
      createdBy: recruiter._id,
    },
  ]);

  await Feedback.create({
    interviewId: interviews[1]._id,
    candidateId: candidates[0]._id,
    interviewerId: interviewer._id,
    ratings: {
      technicalKnowledge: 5,
      communication: 4,
      problemSolving: 5,
      practicalSkills: 5,
      overallPerformance: 5,
    },
    recommendation: 'Strong Hire',
    notes: 'Excellent MERN fundamentals and clean component structure.',
    submittedAt: daysAgo(24),
  });

  // 7. Seed Internships (1 ending soon to demonstrate completion alert, 1 completed)
  const int1Code = await getNextCode('INT', 'internship_code');
  const int2Code = await getNextCode('INT', 'internship_code');

  const internships = await Internship.insertMany([
    {
      internshipCode: int1Code,
      candidateId: candidates[0]._id,
      departmentId: deptByCode.IT._id,
      positionId: positions[0]._id,
      mentorId: interviewer._id,
      startDate: daysAgo(85),
      endDate: daysFromNow(5),
      duration: '3 Months',
      stipend: 15000,
      workMode: 'Hybrid',
      status: 'Active',
      notes: 'Assigned to HireFlow core engineering squad.',
    },
    {
      internshipCode: int2Code,
      candidateId: candidates[2]._id,
      departmentId: deptByCode.DM._id,
      positionId: positions[2]._id,
      mentorId: admin._id,
      startDate: daysAgo(95),
      endDate: daysAgo(5),
      duration: '3 Months',
      stipend: 12000,
      workMode: 'Remote',
      status: 'Completed',
      completionReview: {
        approved: true,
        approvedBy: admin._id,
        approvedAt: daysAgo(4),
        remarks: 'Delivered strong organic traffic improvements.',
        outcome: 'convert',
      },
    },
  ]);

  // 8. Seed Employee & Onboarding (from completed internship)
  const empCode = await getNextCode('EMP', 'employee_code');
  const employee = await Employee.create({
    employeeCode: empCode,
    candidateId: candidates[2]._id,
    internshipId: internships[1]._id,
    fullName: candidates[2].fullName,
    email: candidates[2].email,
    phone: candidates[2].phone,
    departmentId: deptByCode.DM._id,
    designation: 'Junior SEO Specialist',
    joiningDate: daysFromNow(3),
    employmentType: 'Full-time',
    salary: 420000,
    reportingManagerId: admin._id,
    offerStatus: 'Accepted',
    status: 'Onboarding',
    convertedBy: admin._id,
  });

  const checklist = DEFAULT_ONBOARDING_CHECKLIST.map((item, idx) => ({
    ...item,
    completed: idx < 4,
    completedBy: idx < 4 ? admin._id : null,
    completedAt: idx < 4 ? daysAgo(2) : null,
  }));

  await Onboarding.create({
    employeeId: employee._id,
    candidateId: candidates[2]._id,
    internshipId: internships[1]._id,
    departmentId: deptByCode.DM._id,
    designation: 'Junior SEO Specialist',
    joiningDate: daysFromNow(3),
    checklist,
    progress: 40,
    status: 'In Progress',
  });

  // 9. Seed Settings, Notifications, Activity Logs
  await Setting.create({ key: 'global' });

  await Notification.insertMany([
    {
      recipientId: admin._id,
      title: 'Internship Completion Review Pending',
      message: `${candidates[0].fullName}'s internship (${int1Code}) ends in 5 days.`,
      type: 'internship',
      relatedEntity: { entityType: 'Internship', entityId: internships[0]._id },
    },
    {
      recipientId: interviewer._id,
      title: 'Upcoming Technical Interview',
      message: `Technical Round with ${candidates[1].fullName} is scheduled for tomorrow at 11:00 AM.`,
      type: 'interview',
      relatedEntity: { entityType: 'Interview', entityId: interviews[0]._id },
    },
  ]);

  await ActivityLog.insertMany([
    {
      actorId: admin._id,
      actorName: admin.name,
      action: 'EMPLOYEE_CONVERTED',
      entityType: 'Employee',
      entityId: employee._id,
      newValue: { employeeCode: empCode, fullName: employee.fullName },
    },
    {
      actorId: recruiter._id,
      actorName: recruiter.name,
      action: 'INTERVIEW_SCHEDULED',
      entityType: 'Interview',
      entityId: interviews[0]._id,
      newValue: { candidate: candidates[1].fullName, roundName: 'Technical Round' },
    },
  ]);

  console.log('Seed completed successfully!');
  console.log('Demo Accounts:');
  console.log('  Admin:       admin@hireflow.local / Admin@123');
  console.log('  Recruiter:   recruiter@hireflow.local / Recruiter@123');
  console.log('  Interviewer: interviewer@hireflow.local / Interviewer@123');
  process.exit(0);
};

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
