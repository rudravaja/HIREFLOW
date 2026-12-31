import crypto from 'crypto';
import { Job } from '../models/Job.js';
import { Candidate } from '../models/Candidate.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';
import { invalidatePublicCatalogCache } from './publicController.js';

const makeSlug = (title) => {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
};

export const listJobs = asyncHandler(async (req, res) => {
  const { status, departmentId, employmentType, search, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (departmentId) filter.departmentId = departmentId;
  if (employmentType) filter.employmentType = employmentType;
  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { location: { $regex: search, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));
  const skip = (pageNum - 1) * limitNum;

  const [jobs, total] = await Promise.all([
    Job.find(filter)
      .populate('departmentId', 'name code')
      .populate('createdBy', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Job.countDocuments(filter),
  ]);

  const jobIds = jobs.map((j) => j._id);
  const appCounts = await Candidate.aggregate([
    { $match: { jobId: { $in: jobIds }, isArchived: false } },
    { $group: { _id: '$jobId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(appCounts.map((c) => [String(c._id), c.count]));

  const enriched = jobs.map((j) => ({
    ...j,
    applicantCount: countMap.get(String(j._id)) || 0,
  }));

  return sendSuccess(res, {
    data: enriched,
    meta: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  });
});

export const getJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id)
    .populate('departmentId', 'name code')
    .populate('createdBy', 'name email')
    .lean();

  if (!job) {
    throw new AppError('Job not found', 404);
  }

  const candidates = await Candidate.find({ jobId: job._id, isArchived: false })
    .select('candidateCode fullName email phone stage appliedAt assignedRecruiterId')
    .populate('assignedRecruiterId', 'name')
    .sort({ createdAt: -1 })
    .lean();

  return sendSuccess(res, { data: { job, candidates } });
});

export const createJob = asyncHandler(async (req, res) => {
  const job = await Job.create({
    ...req.body,
    slug: makeSlug(req.body.title),
    createdBy: req.user._id,
  });
  invalidatePublicCatalogCache();

  await recordActivity({
    actor: req.user,
    action: 'JOB_CREATED',
    entityType: 'Job',
    entityId: job._id,
    newValue: { title: job.title, employmentType: job.employmentType, openings: job.openings },
  });

  const populated = await Job.findById(job._id)
    .populate('departmentId', 'name code')
    .lean();

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Job created successfully',
    data: populated,
  });
});

export const updateJob = asyncHandler(async (req, res) => {
  const existing = await Job.findById(req.params.id);
  if (!existing) {
    throw new AppError('Job not found', 404);
  }

  const updated = await Job.findByIdAndUpdate(req.params.id, req.body, { new: true })
    .populate('departmentId', 'name code')
    .lean();
  invalidatePublicCatalogCache();

  await recordActivity({
    actor: req.user,
    action: 'JOB_UPDATED',
    entityType: 'Job',
    entityId: updated._id,
    oldValue: { title: existing.title, status: existing.status, openings: existing.openings },
    newValue: { title: updated.title, status: updated.status, openings: updated.openings },
  });

  return sendSuccess(res, {
    message: 'Job updated successfully',
    data: updated,
  });
});
