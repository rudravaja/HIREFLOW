import { Router } from 'express';
import { listActivityLogs } from '../controllers/activityLogController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticate, authorize('admin', 'recruiter'), listActivityLogs);

export default router;
