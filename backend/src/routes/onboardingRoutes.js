import { Router } from 'express';
import { listOnboardings, updateOnboardingTask } from '../controllers/employeeController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { updateOnboardingTaskSchema } from '../validators/employeeValidator.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/', listOnboardings);
router.patch('/:employeeId/tasks', validate(updateOnboardingTaskSchema), updateOnboardingTask);

export default router;
