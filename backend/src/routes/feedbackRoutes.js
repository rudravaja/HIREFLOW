import { Router } from 'express';
import { submitFeedback, getInterviewFeedback } from '../controllers/interviewController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { submitFeedbackSchema } from '../validators/interviewValidator.js';

const router = Router();

router.use(authenticate);

router.get('/:interviewId', getInterviewFeedback);
router.post('/', authorize('interviewer', 'admin', 'recruiter'), validate(submitFeedbackSchema), submitFeedback);

export default router;
