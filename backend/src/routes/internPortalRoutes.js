import { Router } from 'express';
import { authenticate, authorize, requirePortal } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadAttachments } from '../middleware/upload.js';
import { assignMentorSchema, createInternshipSchema } from '../validators/internshipValidator.js';
import { createInternship, removeInternship } from '../controllers/internshipController.js';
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
  serveAttachmentProxy,
  getPortalFormOptions,
  getPortalActivity,
} from '../controllers/internPortalController.js';

const router = Router();
router.use(authenticate, requirePortal('intern_portal'));

// Dashboards
router.get('/admin/overview', authorize('guide'), getAdminOverview);
router.get('/admin/interns/:internshipId', authorize('guide', 'mentor'), getInternFullProfile);
router.get('/mentor/dashboard', authorize('mentor'), getMentorDashboard);
router.get('/intern/dashboard', authorize('intern'), getInternDashboard);

// Guide Intern Creation & Activity
router.get('/form-options', authorize('guide'), getPortalFormOptions);
router.post('/interns', authorize('guide'), validate(createInternshipSchema), createInternship);
router.delete('/interns/:id', authorize('guide'), removeInternship);
router.get('/activity', authorize('guide'), getPortalActivity);

// Mentor Management & Assignment
router.get('/mentors', authorize('guide'), listMentors);
router.patch('/internships/:internshipId/assign-mentor', authorize('guide'), validate(assignMentorSchema), assignMentor);

// Tasks, Progress & Comments
router.get('/tasks', authorize('guide', 'mentor', 'intern'), listTasks);
router.get('/tasks/:id', authorize('guide', 'mentor', 'intern'), getTaskDetail);
router.post('/tasks', authorize('mentor', 'guide'), uploadAttachments.array('attachments', 5), validate(createTaskSchema), createTask);
router.patch('/tasks/:id', authorize('mentor', 'guide'), validate(updateTaskSchema), updateTask);
router.patch('/tasks/:id/intern-status', authorize('intern'), validate(internTaskStatusSchema), internUpdateTaskStatus);
router.post('/tasks/:id/comments', authorize('guide', 'mentor', 'intern'), validate(taskCommentSchema), addTaskComment);
router.post('/tasks/:id/progress', authorize('intern'), uploadAttachments.array('attachments', 5), validate(progressUpdateSchema), addTaskProgressUpdate);

// Submissions & Reviews
router.get('/submissions', authorize('guide', 'mentor', 'intern'), listSubmissions);
router.post('/tasks/:id/submit', authorize('intern'), uploadAttachments.array('attachments', 5), validate(submissionSchema), submitTaskWork);
router.post('/submissions/:submissionId/review', authorize('mentor', 'guide'), validate(reviewSubmissionSchema), reviewTaskSubmission);

// Daily Work Logs
router.get('/daily-logs', authorize('guide', 'mentor', 'intern'), listDailyLogs);
router.post('/daily-logs', authorize('intern'), uploadAttachments.array('attachments', 5), validate(dailyLogSchema), createDailyLog);
router.patch('/daily-logs/:id', authorize('intern'), uploadAttachments.array('attachments', 5), updateDailyLog);
router.post('/daily-logs/:id/review', authorize('mentor', 'guide'), validate(reviewDailyLogSchema), reviewDailyLog);

// Evaluations & CSV Exports
router.get('/evaluations', authorize('guide', 'mentor', 'intern'), listEvaluations);
router.post('/evaluations', authorize('mentor', 'guide'), validate(evaluationSchema), createEvaluation);
router.get('/export/csv', authorize('guide'), exportInternshipReportCsv);
router.get('/attachments/view', authorize('guide', 'mentor', 'intern'), serveAttachmentProxy);
router.get('/attachments/:fileName', authorize('guide', 'mentor', 'intern'), serveAttachmentFile);

export default router;
