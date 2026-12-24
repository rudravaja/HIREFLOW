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
router.get('/admin/overview', authorize('admin', 'recruiter', 'guide'), getAdminOverview);
router.get('/admin/interns/:internshipId', authorize('admin', 'recruiter', 'guide', 'mentor'), getInternFullProfile);
router.get('/mentor/dashboard', authorize('mentor', 'admin', 'guide'), getMentorDashboard);
router.get('/intern/dashboard', authorize('intern'), getInternDashboard);

// Mentor Management & Assignment
router.get('/mentors', authorize('admin', 'recruiter', 'guide'), listMentors);
router.patch('/internships/:internshipId/assign-mentor', authorize('admin', 'guide'), validate(assignMentorSchema), assignMentor);

// Tasks, Progress & Comments
router.get('/tasks', authorize('admin', 'guide', 'mentor', 'intern'), listTasks);
router.get('/tasks/:id', authorize('admin', 'guide', 'mentor', 'intern'), getTaskDetail);
router.post('/tasks', authorize('mentor', 'admin'), uploadAttachments.array('attachments', 5), validate(createTaskSchema), createTask);
router.patch('/tasks/:id', authorize('mentor', 'admin'), validate(updateTaskSchema), updateTask);
router.patch('/tasks/:id/intern-status', authorize('intern'), validate(internTaskStatusSchema), internUpdateTaskStatus);
router.post('/tasks/:id/comments', authorize('admin', 'guide', 'mentor', 'intern'), validate(taskCommentSchema), addTaskComment);
router.post('/tasks/:id/progress', authorize('intern'), uploadAttachments.array('attachments', 5), validate(progressUpdateSchema), addTaskProgressUpdate);

// Submissions & Reviews
router.get('/submissions', authorize('admin', 'guide', 'mentor', 'intern'), listSubmissions);
router.post('/tasks/:id/submit', authorize('intern'), uploadAttachments.array('attachments', 5), validate(submissionSchema), submitTaskWork);
router.post('/submissions/:submissionId/review', authorize('mentor', 'admin'), validate(reviewSubmissionSchema), reviewTaskSubmission);

// Daily Work Logs
router.get('/daily-logs', authorize('admin', 'guide', 'mentor', 'intern'), listDailyLogs);
router.post('/daily-logs', authorize('intern'), uploadAttachments.array('attachments', 5), validate(dailyLogSchema), createDailyLog);
router.patch('/daily-logs/:id', authorize('intern'), uploadAttachments.array('attachments', 5), updateDailyLog);
router.post('/daily-logs/:id/review', authorize('mentor', 'admin'), validate(reviewDailyLogSchema), reviewDailyLog);

// Evaluations & CSV Exports
router.get('/evaluations', authorize('admin', 'guide', 'mentor', 'intern'), listEvaluations);
router.post('/evaluations', authorize('mentor', 'admin'), validate(evaluationSchema), createEvaluation);
router.get('/export/csv', authorize('admin', 'recruiter', 'guide'), exportInternshipReportCsv);
router.get('/attachments/:fileName', authorize('admin', 'recruiter', 'guide', 'mentor', 'intern'), serveAttachmentFile);

export default router;
