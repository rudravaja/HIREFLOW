import { Department } from '../models/Department.js';
import { Candidate } from '../models/Candidate.js';
import { Internship } from '../models/Internship.js';
import { Employee } from '../models/Employee.js';
import { Job } from '../models/Job.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';
import { invalidatePublicCatalogCache } from './publicController.js';

export const listDepartments = asyncHandler(async (req, res) => {
  const { isActive, search } = req.query;
  const filter = {};
  if (isActive !== undefined && isActive !== '') filter.isActive = isActive === 'true';
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { code: { $regex: search, $options: 'i' } },
    ];
  }

  const departments = await Department.find(filter)
    .populate('departmentHeadId', 'name email role')
    .sort({ name: 1 })
    .lean();

  const [candCounts, internCounts, empCounts, jobCounts] = await Promise.all([
    Candidate.aggregate([
      { $match: { isArchived: false } },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } },
    ]),
    Internship.aggregate([
      { $match: { status: { $in: ['Active', 'Upcoming'] } } },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } },
    ]),
    Employee.aggregate([
      { $match: { status: { $in: ['Onboarding', 'Active'] } } },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } },
    ]),
    Job.aggregate([
      { $match: { status: 'open' } },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } },
    ]),
  ]);

  const toMap = (arr) => new Map(arr.map((i) => [String(i._id), i.count]));
  const cMap = toMap(candCounts);
  const iMap = toMap(internCounts);
  const eMap = toMap(empCounts);
  const jMap = toMap(jobCounts);

  const enriched = departments.map((dept) => {
    const id = String(dept._id);
    return {
      ...dept,
      stats: {
        candidates: cMap.get(id) || 0,
        activeInterns: iMap.get(id) || 0,
        employees: eMap.get(id) || 0,
        openJobs: jMap.get(id) || 0,
      },
    };
  });

  return sendSuccess(res, { data: enriched });
});

export const getDepartment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const department = await Department.findById(id)
    .populate('departmentHeadId', 'name email role')
    .lean();

  if (!department) {
    throw new AppError('Department not found', 404);
  }

  const [candidates, internships, employees, jobs] = await Promise.all([
    Candidate.find({ departmentId: id, isArchived: false })
      .select('candidateCode fullName email stage appliedAt jobId')
      .populate('jobId', 'title')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    Internship.find({ departmentId: id })
      .populate('candidateId', 'fullName email candidateCode')
      .populate('positionId', 'title')
      .populate('mentorId', 'name')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    Employee.find({ departmentId: id })
      .select('employeeCode fullName email designation employmentType status joiningDate')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    Job.find({ departmentId: id })
      .select('title employmentType openings status')
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  return sendSuccess(res, {
    data: {
      department,
      candidates,
      internships,
      employees,
      jobs,
    },
  });
});

export const createDepartment = asyncHandler(async (req, res) => {
  const { name, code, description, departmentHeadId } = req.body;
  const department = await Department.create({
    name,
    code,
    description,
    departmentHeadId: departmentHeadId || null,
  });
  invalidatePublicCatalogCache();

  await recordActivity({
    actor: req.user,
    action: 'DEPARTMENT_CREATED',
    entityType: 'Department',
    entityId: department._id,
    newValue: { name: department.name, code: department.code },
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Department created successfully',
    data: department,
  });
});

export const updateDepartment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await Department.findById(id);
  if (!existing) {
    throw new AppError('Department not found', 404);
  }

  const updates = { ...req.body };
  if (updates.departmentHeadId === '') updates.departmentHeadId = null;

  const updated = await Department.findByIdAndUpdate(id, updates, { new: true })
    .populate('departmentHeadId', 'name email role')
    .lean();
  invalidatePublicCatalogCache();

  await recordActivity({
    actor: req.user,
    action: 'DEPARTMENT_UPDATED',
    entityType: 'Department',
    entityId: updated._id,
    oldValue: { name: existing.name, code: existing.code, isActive: existing.isActive },
    newValue: { name: updated.name, code: updated.code, isActive: updated.isActive },
  });

  return sendSuccess(res, {
    message: 'Department updated successfully',
    data: updated,
  });
});

export const deleteOrDeactivateDepartment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const department = await Department.findById(id);
  if (!department) {
    throw new AppError('Department not found', 404);
  }

  const [candCount, internCount, empCount, jobCount] = await Promise.all([
    Candidate.countDocuments({ departmentId: id, isArchived: false }),
    Internship.countDocuments({ departmentId: id, status: { $in: ['Active', 'Upcoming'] } }),
    Employee.countDocuments({ departmentId: id, status: { $in: ['Onboarding', 'Active'] } }),
    Job.countDocuments({ departmentId: id, status: 'open' }),
  ]);

  if (candCount + internCount + empCount + jobCount > 0) {
    department.isActive = false;
    await department.save();
    invalidatePublicCatalogCache();

    await recordActivity({
      actor: req.user,
      action: 'DEPARTMENT_DEACTIVATED',
      entityType: 'Department',
      entityId: department._id,
      metadata: { reason: 'Associated with active records' },
    });

    return sendSuccess(res, {
      message: 'Department has active records and was deactivated instead of deleted',
      data: department,
    });
  }

  await Department.findByIdAndDelete(id);
  invalidatePublicCatalogCache();
  await recordActivity({
    actor: req.user,
    action: 'DEPARTMENT_DELETED',
    entityType: 'Department',
    entityId: department._id,
    oldValue: { name: department.name, code: department.code },
  });

  return sendSuccess(res, {
    message: 'Department deleted successfully',
    data: { _id: id },
  });
});
