import { Router } from 'express';
import { getReports } from '../controllers/reportController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticate, authorize('admin', 'recruiter'), getReports);

export default router;
