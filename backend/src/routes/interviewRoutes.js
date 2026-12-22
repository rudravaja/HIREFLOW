import { Router } from 'express';
import {
  listInterviews,
  checkInterviewerConflict,
  scheduleInterview,
  updateInterview,
} from '../controllers/interviewController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createInterviewSchema,
  updateInterviewSchema,
} from '../validators/interviewValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', listInterviews);
router.get('/check-conflict', authorize('admin', 'recruiter'), checkInterviewerConflict);
router.post('/', authorize('admin', 'recruiter'), validate(createInterviewSchema), scheduleInterview);
router.patch('/:id', authorize('admin', 'recruiter'), validate(updateInterviewSchema), updateInterview);

export default router;
