import mongoose from 'mongoose';
import { Job } from '../models/Job.js';
import { Department } from '../models/Department.js';
import { Candidate } from '../models/Candidate.js';
import { EmailVerification } from '../models/EmailVerification.js';
import { User } from '../models/User.js';
import { getNextCode } from '../models/Counter.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  uploadResumeFile,
  saveLocalResumeFile,
  removeLocalResumeFile,
} from '../services/storageService.js';
import { isCloudinaryConfigured } from '../config/cloudinary.js';
import { recordActivity } from '../services/activityLogService.js';
import { createNotification } from '../services/notificationService.js';

const PUBLIC_CACHE_TTL_MS = 60_000;
let publicCatalogCache = {
  departments: null,
  jobs: null,
  expiresAt: 0,
  inflight: null,
};

export const invalidatePublicCatalogCache = () => {
  publicCatalogCache = {
    departments: null,
    jobs: null,
    expiresAt: 0,
    inflight: null,
  };
};

const loadPublicCatalog = async () => {
  const now = Date.now();
  if (
    publicCatalogCache.departments &&
    publicCatalogCache.jobs &&
    now < publicCatalogCache.expiresAt
  ) {
    return publicCatalogCache;
  }

  if (publicCatalogCache.inflight) {
    return publicCatalogCache.inflight;
  }

  const inflight = Promise.all([
    Department.find({ isActive: true })
      .select('name code description')
      .sort({ name: 1 })
      .lean(),
    Job.find({ status: 'open' })
      .select('-createdBy')
      .sort({ createdAt: -1 })
      .lean(),
  ])
    .then(([departments, rawJobs]) => {
      const deptMap = new Map(
        departments.map((d) => [String(d._id), { _id: d._id, name: d.name, code: d.code }])
      );
      const jobs = [];
      for (const job of rawJobs) {
        const dept = deptMap.get(String(job.departmentId));
        if (!dept) continue;
        jobs.push({ ...job, departmentId: dept });
      }
      publicCatalogCache = {
        departments,
        jobs,
        expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
        inflight: null,
      };
      return publicCatalogCache;
    })
    .catch((err) => {
      publicCatalogCache.inflight = null;
      throw err;
    });

  publicCatalogCache.inflight = inflight;
  return inflight;
};

export const listPublicDepartments = asyncHandler(async (req, res) => {
  const { departments } = await loadPublicCatalog();
  res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
  return sendSuccess(res, { data: departments });
});

export const listPublicJobs = asyncHandler(async (req, res) => {
  const { type = 'all', departmentId, search } = req.query;
  const { jobs } = await loadPublicCatalog();

  const normalizedSearch = typeof search === 'string' ? search.trim().toLowerCase() : '';
  const hasDeptFilter = Boolean(departmentId && mongoose.Types.ObjectId.isValid(departmentId));

  const filtered = jobs.filter((job) => {
    if (hasDeptFilter && String(job.departmentId?._id) !== String(departmentId)) {
      return false;
    }
    if (type === 'internship' && job.employmentType !== 'Internship') {
      return false;
    }
    if (type === 'job' && job.employmentType === 'Internship') {
      return false;
    }
    if (normalizedSearch) {
      const title = String(job.title || '').toLowerCase();
      const location = String(job.location || '').toLowerCase();
      const description = String(job.description || '').toLowerCase();
      if (
        !title.includes(normalizedSearch) &&
        !location.includes(normalizedSearch) &&
        !description.includes(normalizedSearch)
      ) {
        return false;
      }
    }
    return true;
  });

  res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
  return sendSuccess(res, { data: filtered });
});

export const getPublicJob = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Opportunity not found', 404);
  }

  const { jobs } = await loadPublicCatalog();
  const job = jobs.find((j) => String(j._id) === String(id));

  if (!job) {
    throw new AppError('This opportunity is no longer accepting applications', 404);
  }

  res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
  return sendSuccess(res, { data: job });
});

export const submitPublicApplication = asyncHandler(async (req, res) => {
  const {
    website,
    fullName,
    email,
    phone,
    location,
    jobId,
    education,
    college,
    skills,
    experienceLevel,
    availability,
    coverNote,
  } = req.body;

  // Honeypot anti-spam check
  if (website && String(website).trim().length > 0) {
    throw new AppError('Invalid submission detected', 400);
  }

  if (!mongoose.Types.ObjectId.isValid(jobId)) {
    throw new AppError('Selected job or internship is invalid', 400);
  }

  if (!req.file) {
    throw new AppError('Please upload your resume in PDF format (max 5 MB)', 400);
  }

  const [job, verification, duplicate] = await Promise.all([
    Job.findOne({ _id: jobId, status: 'open' })
      .populate('departmentId', 'name code isActive')
      .lean(),
    EmailVerification.findOne({ email }).lean(),
    Candidate.findOne({ email, jobId, isArchived: false }).select('_id').lean(),
  ]);

  if (!job || !job.departmentId || job.departmentId.isActive === false) {
    throw new AppError('This position is no longer open for applications', 404);
  }

  if (!verification || verification.status !== 'verified') {
    throw new AppError(
      'Please verify your email address with the 6-digit OTP before submitting your application.',
      403
    );
  }

  if (duplicate) {
    throw new AppError(
      'You have already submitted an application for this position.',
      409
    );
  }

  // Save PDF locally immediately (~5ms) so response returns fast, then sync to Cloudinary in background
  const [localResumeInfo, candidateCode] = await Promise.all([
    saveLocalResumeFile(req.file),
    getNextCode('CAN', 'candidate_code'),
  ]);
  const resumeInfo = localResumeInfo;
  const applicationType = job.employmentType === 'Internship' ? 'Internship' : 'Job';

  // Server strictly enforces source = 'website' and initial stage = 'Applied'
  const candidate = await Candidate.create({
    candidateCode,
    fullName,
    email,
    phone,
    location,
    jobId: job._id,
    departmentId: job.departmentId._id,
    education,
    college,
    skills,
    experienceLevel: applicationType === 'Internship' ? 'Fresher' : experienceLevel,
    availability,
    coverNote,
    source: 'website',
    applicationType,
    stage: 'Applied',
    emailVerified: true,
    emailVerifiedAt: verification.verifiedAt || new Date(),
    emailVerificationStatus: 'Verified',
    appliedAt: new Date(),
    resumeUrl: resumeInfo.url,
    resumePublicId: resumeInfo.publicId,
    resumeOriginalName: resumeInfo.originalName,
  });

  // Dispatch non-blocking Cloudinary upload, activity log & staff notifications so response returns immediately
  const resumeFileForCloud = req.file;
  void Promise.all([
    isCloudinaryConfigured && localResumeInfo
      ? uploadResumeFile(resumeFileForCloud)
          .then(async (cloudInfo) => {
            if (cloudInfo?.url && cloudInfo?.publicId) {
              await Candidate.findByIdAndUpdate(candidate._id, {
                $set: {
                  resumeUrl: cloudInfo.url,
                  resumePublicId: cloudInfo.publicId,
                },
              });
              await removeLocalResumeFile(localResumeInfo.filePath);
            }
          })
          .catch((err) => {
            console.error('Background Cloudinary resume sync error (local copy retained):', err.message);
          })
      : Promise.resolve(),
    recordActivity({
      actor: { _id: candidate._id, name: `${candidate.fullName} (Online Applicant)` },
      action: 'PUBLIC_APPLICATION_SUBMITTED',
      entityType: 'Candidate',
      entityId: candidate._id,
      newValue: {
        candidateCode: candidate.candidateCode,
        fullName: candidate.fullName,
        jobTitle: job.title,
        source: 'website',
        applicationType,
      },
    }),
    User.find({ role: { $in: ['admin', 'recruiter'] }, isActive: true })
      .select('_id')
      .lean()
      .then((staff) => {
        if (!staff.length) return null;
        return createNotification({
          recipientIds: staff.map((u) => u._id),
          title: 'New Online Application',
          message: `${candidate.fullName} applied online for ${job.title} (${candidate.candidateCode})`,
          type: 'info',
          entityType: 'Candidate',
          entityId: candidate._id,
        });
      }),
  ]).catch((err) => {
    console.error('Background public application post-tasks error:', err.message);
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Application submitted successfully',
    data: {
      referenceCode: candidate.candidateCode,
      fullName: candidate.fullName,
      email: candidate.email,
      jobTitle: job.title,
      departmentName: job.departmentId.name,
      applicationType,
      appliedAt: candidate.appliedAt,
    },
  });
});
