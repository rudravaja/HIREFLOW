import { Employee } from '../models/Employee.js';
import { Onboarding, DEFAULT_ONBOARDING_CHECKLIST } from '../models/Onboarding.js';
import { getNextCode } from '../models/Counter.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordActivity } from '../services/activityLogService.js';
import { sendEmail, buildOnboardingCompletedEmail } from '../services/emailService.js';

export const listEmployees = asyncHandler(async (req, res) => {
  const { departmentId, status, employmentType, search, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (departmentId) filter.departmentId = departmentId;
  if (status) filter.status = status;
  if (employmentType) filter.employmentType = employmentType;
  if (search) {
    filter.$or = [
      { fullName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { employeeCode: { $regex: search, $options: 'i' } },
      { designation: { $regex: search, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));
  const skip = (pageNum - 1) * limitNum;

  const [employees, total, totalCount, activeCount, onboardingCount] = await Promise.all([
    Employee.find(filter)
      .populate('departmentId', 'name code')
      .populate('reportingManagerId', 'name email')
      .populate('internshipId', 'internshipCode')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Employee.countDocuments(filter),
    Employee.countDocuments(),
    Employee.countDocuments({ status: 'Active' }),
    Employee.countDocuments({ status: 'Onboarding' }),
  ]);

  const employeeIds = employees.map((e) => e._id);
  const onboardings = await Onboarding.find({ employeeId: { $in: employeeIds } })
    .select('employeeId progress status')
    .lean();
  const obMap = new Map(onboardings.map((o) => [String(o.employeeId), o]));

  const enriched = employees.map((e) => ({
    ...e,
    onboarding: obMap.get(String(e._id)) || null,
  }));

  return sendSuccess(res, {
    data: enriched,
    meta: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      summary: {
        totalEmployees: totalCount,
        activeEmployees: activeCount,
        pendingOnboarding: onboardingCount,
      },
    },
  });
});

export const getEmployee = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id)
    .populate('departmentId', 'name code')
    .populate('reportingManagerId', 'name email')
    .populate('candidateId', 'candidateCode fullName email phone resumeUrl')
    .populate('internshipId')
    .lean();

  if (!employee) throw new AppError('Employee not found', 404);

  const onboarding = await Onboarding.findOne({ employeeId: employee._id })
    .populate('checklist.completedBy', 'name')
    .lean();

  return sendSuccess(res, { data: { employee, onboarding } });
});

export const createEmployee = asyncHandler(async (req, res) => {
  const payload = { ...req.body };
  const existing = await Employee.findOne({ email: payload.email });
  if (existing) {
    throw new AppError('An employee with this email already exists', 409);
  }

  const employeeCode = await getNextCode('EMP', 'employee_code');
  const employee = await Employee.create({
    ...payload,
    employeeCode,
    joiningDate: new Date(payload.joiningDate),
    reportingManagerId: payload.reportingManagerId || null,
    status: 'Onboarding',
    convertedBy: req.user._id,
  });

  const onboarding = await Onboarding.create({
    employeeId: employee._id,
    candidateId: payload.candidateId || null,
    internshipId: payload.internshipId || null,
    departmentId: payload.departmentId,
    designation: payload.designation,
    joiningDate: new Date(payload.joiningDate),
    checklist: DEFAULT_ONBOARDING_CHECKLIST.map((item) => ({
      ...item,
      completed: false,
      waived: false,
    })),
    progress: 0,
    status: 'Pending',
  });

  await recordActivity({
    actor: req.user,
    action: 'EMPLOYEE_CREATED',
    entityType: 'Employee',
    entityId: employee._id,
    newValue: { employeeCode: employee.employeeCode, fullName: employee.fullName },
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Employee and onboarding checklist created',
    data: { employee, onboarding },
  });
});

export const updateEmployee = asyncHandler(async (req, res) => {
  const existing = await Employee.findById(req.params.id);
  if (!existing) throw new AppError('Employee not found', 404);

  const updates = { ...req.body };
  if (updates.reportingManagerId === '') updates.reportingManagerId = null;
  if (updates.joiningDate) updates.joiningDate = new Date(updates.joiningDate);

  const updated = await Employee.findByIdAndUpdate(req.params.id, updates, { new: true })
    .populate('departmentId', 'name code')
    .populate('reportingManagerId', 'name email')
    .lean();

  await recordActivity({
    actor: req.user,
    action: 'EMPLOYEE_UPDATED',
    entityType: 'Employee',
    entityId: updated._id,
    oldValue: { status: existing.status, designation: existing.designation },
    newValue: { status: updated.status, designation: updated.designation },
  });

  return sendSuccess(res, { message: 'Employee updated successfully', data: updated });
});

export const listOnboardings = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = {};
  if (status) filter.status = status;

  const onboardings = await Onboarding.find(filter)
    .populate('employeeId', 'employeeCode fullName email status')
    .populate('departmentId', 'name code')
    .sort({ joiningDate: 1 })
    .lean();

  return sendSuccess(res, { data: onboardings });
});

export const updateOnboardingTask = asyncHandler(async (req, res) => {
  const { employeeId } = req.params;
  const { key, completed, waived, waivedReason } = req.body;

  const onboarding = await Onboarding.findOne({ employeeId });
  if (!onboarding) throw new AppError('Onboarding record not found', 404);

  const taskIndex = onboarding.checklist.findIndex((t) => t.key === key);
  if (taskIndex === -1) throw new AppError('Checklist task not found', 404);
  const task = onboarding.checklist[taskIndex];

  const isMarkingDone = completed === true || waived === true;
  if (isMarkingDone) {
    const hasIncompletePrevious = onboarding.checklist
      .slice(0, taskIndex)
      .some((t) => !(t.completed || t.waived));
    if (hasIncompletePrevious) {
      throw new AppError('Please complete previous onboarding steps in sequence first', 400);
    }
  } else if (completed === false) {
    const hasCompletedLater = onboarding.checklist
      .slice(taskIndex + 1)
      .some((t) => t.completed || t.waived);
    if (hasCompletedLater) {
      throw new AppError('Uncheck later onboarding steps before unchecking this step', 400);
    }
  }

  if (completed !== undefined) {
    task.completed = completed;
    task.completedBy = completed ? req.user._id : null;
    task.completedAt = completed ? new Date() : null;
  }

  if (waived !== undefined) {
    if (waived && !waivedReason) {
      throw new AppError('A reason is required when waiving an onboarding task', 400);
    }
    task.waived = waived;
    task.waivedReason = waived ? waivedReason : '';
    if (waived) {
      task.completedBy = req.user._id;
      task.completedAt = new Date();
    }
  }

  const totalTasks = onboarding.checklist.length;
  const doneTasks = onboarding.checklist.filter((t) => t.completed || t.waived).length;
  const progress = Math.round((doneTasks / totalTasks) * 100);
  const allRequiredDone = onboarding.checklist
    .filter((t) => t.required)
    .every((t) => t.completed || t.waived);

  onboarding.progress = progress;
  if (allRequiredDone && progress === 100) {
    onboarding.status = 'Completed';
    onboarding.completedAt = new Date();
    const updatedEmp = await Employee.findByIdAndUpdate(
      employeeId,
      { status: 'Active' },
      { new: true }
    )
      .populate('departmentId', 'name')
      .lean();

    await recordActivity({
      actor: req.user,
      action: 'EMPLOYEE_ONBOARDED',
      entityType: 'Employee',
      entityId: employeeId,
      newValue: { progress: 100, status: 'Active' },
    });

    if (updatedEmp?.email) {
      const welcomeEmail = buildOnboardingCompletedEmail({
        employeeName: updatedEmp.fullName,
        employeeCode: updatedEmp.employeeCode,
        designation: updatedEmp.designation,
        departmentName: updatedEmp.departmentId?.name || '',
      });
      await sendEmail({
        to: updatedEmp.email,
        ...welcomeEmail,
        eventType: 'ONBOARDING_COMPLETED',
        entityType: 'Employee',
        entityId: employeeId,
        dedupeKey: `onboarding_completed:${employeeId}`,
      });
    }
  } else if (doneTasks > 0) {
    onboarding.status = 'In Progress';
    onboarding.completedAt = null;
  } else {
    onboarding.status = 'Pending';
    onboarding.completedAt = null;
  }

  await onboarding.save();

  if (waived) {
    await recordActivity({
      actor: req.user,
      action: 'ONBOARDING_TASK_WAIVED',
      entityType: 'Onboarding',
      entityId: onboarding._id,
      metadata: { key, waivedReason, employeeId },
    });
  }

  const populated = await Onboarding.findById(onboarding._id)
    .populate('checklist.completedBy', 'name')
    .lean();

  return sendSuccess(res, {
    message: 'Onboarding checklist updated',
    data: populated,
  });
});
