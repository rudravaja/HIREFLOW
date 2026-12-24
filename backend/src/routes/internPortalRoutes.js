import { Router } from 'express';
import {
  getMentorDashboard,
  getInternDashboard,
  getAdminInternshipWorkspace,
  getInternFullProfile,
  listTasks,
  getTaskDetail,
  createTask,
  updateTask,
  internUpdateTaskStatus,
  addTaskProgressUpdate,
  submitTaskWork,
  reviewTaskSubmission,
  listDailyLogs,
  upsertDailyLog,
  reviewDailyLog,
  listAttendance,
  markAttendance,
  createEvaluation,
  exportInternshipReportCsv,
  serveAttachmentFile,
} from '../controllers/internPortalController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadAttachments } from '../middleware/upload.js';
import {
  createTaskSchema,
  updateTaskSchema,
  internTaskStatusSchema,
  progressUpdateSchema,
  submissionSchema,
  reviewSubmissionSchema,
  dailyLogSchema,
  reviewDailyLogSchema,
  attendanceSchema,
  evaluationSchema,
} from '../validators/internPortalValidator.js';

const router = Router();

router.use(authenticate);

// Private attachment download
router.get('/attachments/:fileName', serveAttachmentFile);

// Role Dashboards & Admin 360° Workspace
router.get('/mentor/dashboard', authorize('admin', 'mentor'), getMentorDashboard);
router.get('/intern/dashboard', authorize('intern'), getInternDashboard);
router.get('/admin/workspace', authorize('admin', 'recruiter'), getAdminInternshipWorkspace);
router.get('/admin/interns/:internshipId', authorize('admin', 'recruiter', 'mentor'), getInternFullProfile);
router.get('/export/csv', authorize('admin', 'recruiter', 'mentor'), exportInternshipReportCsv);

// Tasks, Progress & Submissions
router.get('/tasks', authorize('admin', 'recruiter', 'mentor', 'intern'), listTasks);
router.get('/tasks/:id', authorize('admin', 'recruiter', 'mentor', 'intern'), getTaskDetail);
router.post(
  '/tasks',
  authorize('admin', 'mentor'),
  uploadAttachments.array('attachments', 5),
  validate(createTaskSchema),
  createTask
);
router.patch('/tasks/:id', authorize('admin', 'mentor'), validate(updateTaskSchema), updateTask);
router.patch('/tasks/:id/intern-status', authorize('intern'), validate(internTaskStatusSchema), internUpdateTaskStatus);
router.post(
  '/tasks/:id/progress',
  authorize('intern'),
  uploadAttachments.array('attachments', 5),
  validate(progressUpdateSchema),
  addTaskProgressUpdate
);
router.post(
  '/tasks/:id/submissions',
  authorize('intern'),
  uploadAttachments.array('attachments', 5),
  validate(submissionSchema),
  submitTaskWork
);
router.post(
  '/submissions/:submissionId/review',
  authorize('admin', 'mentor'),
  validate(reviewSubmissionSchema),
  reviewTaskSubmission
);

// Daily Work Blogs / Internship Journal
router.get('/daily-logs', authorize('admin', 'recruiter', 'mentor', 'intern'), listDailyLogs);
router.post(
  '/daily-logs',
  authorize('intern'),
  uploadAttachments.array('attachments', 5),
  validate(dailyLogSchema),
  upsertDailyLog
);
router.patch('/daily-logs/:id/review', authorize('admin', 'mentor'), validate(reviewDailyLogSchema), reviewDailyLog);

// Attendance & Evaluations
router.get('/attendance', authorize('admin', 'recruiter', 'mentor', 'intern'), listAttendance);
router.post('/attendance', authorize('admin', 'mentor', 'intern'), validate(attendanceSchema), markAttendance);
router.post('/evaluations', authorize('admin', 'mentor'), validate(evaluationSchema), createEvaluation);

export default router;
