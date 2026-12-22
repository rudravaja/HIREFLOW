import { Router } from 'express';
import {
  listInternshipPositions,
  createInternshipPosition,
  updateInternshipPosition,
} from '../controllers/internshipController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createInternshipPositionSchema,
  updateInternshipPositionSchema,
} from '../validators/internshipValidator.js';

const router = Router();

router.use(authenticate, authorize('admin', 'recruiter'));

router.get('/', listInternshipPositions);
router.post('/', authorize('admin'), validate(createInternshipPositionSchema), createInternshipPosition);
router.patch('/:id', authorize('admin'), validate(updateInternshipPositionSchema), updateInternshipPosition);

export default router;
