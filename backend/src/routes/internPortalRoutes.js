import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadAttachments } from '../middleware/upload.js';
import { assignMentorSchema } from '../validators/internshipValidator.js';
import {
  createTaskSchema,
  updateTaskSchema,
  internTaskStatusSchema,
  taskCommentSchema,
  progressUpdateSchema,
  submissionSchema,
  reviewSubmissionSchema,
  dailyLogSchema,
  reviewDailyLogSchema,
  evaluationSchema,
} from '../validators/internPortalValidator.js';
import {
  getAdminOverview,
  getInternFullProfile,
  getMentorDashboard,
  getInternDashboard,
  listMentors,
  assignMentor,
  listTasks,
  getTaskDetail,
  createTask,
  updateTask,
  internUpdateTaskStatus,
  addTaskComment,
  addTaskProgressUpdate,
  listSubmissions,
  submitTaskWork,
  reviewTaskSubmission,
  listDailyLogs,
  createDailyLog,
  updateDailyLog,
  reviewDailyLog,
  listEvaluations,
  createEvaluation,
  exportInternshipReportCsv,
  serveAttachmentFile,
} from '../controllers/internPortalController.js';

const router = Router();
router.use(authenticate);

// Dashboards
router.get('/admin/overview', authorize('admin', 'recruiter'), getAdminOverview);
router.get('/admin/interns/:internshipId', authorize('admin', 'recruiter', 'mentor'), getInternFullProfile);
router.get('/mentor/dashboard', authorize('mentor', 'admin'), getMentorDashboard);
router.get('/intern/dashboard', authorize('intern'), getInternDashboard);

// Mentor Management & Assignment
router.get('/mentors', authorize('admin', 'recruiter'), listMentors);
router.patch('/internships/:internshipId/assign-mentor', authorize('admin'), validate(assignMentorSchema), assignMentor);

// Tasks, Progress & Comments
router.get('/tasks', authorize('admin', 'mentor', 'intern'), listTasks);
router.get('/tasks/:id', authorize('admin', 'mentor', 'intern'), getTaskDetail);
router.post('/tasks', authorize('mentor', 'admin'), uploadAttachments.array('attachments', 5), validate(createTaskSchema), createTask);
router.patch('/tasks/:id', authorize('mentor', 'admin'), validate(updateTaskSchema), updateTask);
router.patch('/tasks/:id/intern-status', authorize('intern'), validate(internTaskStatusSchema), internUpdateTaskStatus);
router.post('/tasks/:id/comments', authorize('admin', 'mentor', 'intern'), validate(taskCommentSchema), addTaskComment);
router.post('/tasks/:id/progress', authorize('intern'), uploadAttachments.array('attachments', 5), validate(progressUpdateSchema), addTaskProgressUpdate);

// Submissions & Reviews
router.get('/submissions', authorize('admin', 'mentor', 'intern'), listSubmissions);
router.post('/tasks/:id/submit', authorize('intern'), uploadAttachments.array('attachments', 5), validate(submissionSchema), submitTaskWork);
router.post('/submissions/:submissionId/review', authorize('mentor', 'admin'), validate(reviewSubmissionSchema), reviewTaskSubmission);

// Daily Work Logs
router.get('/daily-logs', authorize('admin', 'mentor', 'intern'), listDailyLogs);
router.post('/daily-logs', authorize('intern'), uploadAttachments.array('attachments', 5), validate(dailyLogSchema), createDailyLog);
router.patch('/daily-logs/:id', authorize('intern'), uploadAttachments.array('attachments', 5), updateDailyLog);
router.post('/daily-logs/:id/review', authorize('mentor', 'admin'), validate(reviewDailyLogSchema), reviewDailyLog);

// Evaluations & CSV Exports
router.get('/evaluations', authorize('admin', 'mentor', 'intern'), listEvaluations);
router.post('/evaluations', authorize('mentor', 'admin'), validate(evaluationSchema), createEvaluation);
router.get('/export/csv', authorize('admin', 'recruiter'), exportInternshipReportCsv);
router.get('/attachments/:fileName', authorize('admin', 'recruiter', 'mentor', 'intern'), serveAttachmentFile);

export default router;
