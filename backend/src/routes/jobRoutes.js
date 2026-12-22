import { Router } from 'express';
import { listJobs, getJob, createJob, updateJob } from '../controllers/jobController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createJobSchema, updateJobSchema } from '../validators/jobValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', listJobs);
router.get('/:id', getJob);
router.post('/', authorize('admin'), validate(createJobSchema), createJob);
router.patch('/:id', authorize('admin'), validate(updateJobSchema), updateJob);

export default router;
