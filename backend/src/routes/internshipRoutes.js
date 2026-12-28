import { Router } from 'express';
import {
  listInternships,
  getInternship,
  createInternship,
  updateInternship,
  addInternshipProgressNote,
  addInternshipReview,
  handleInternshipCompletion,
  convertInternToEmployee,
  removeInternship,
} from '../controllers/internshipController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createInternshipSchema,
  updateInternshipSchema,
  completeInternshipActionSchema,
  convertInternSchema,
} from '../validators/internshipValidator.js';

const router = Router();

router.use(authenticate, authorize('admin', 'recruiter'));

router.get('/', listInternships);
router.get('/:id', getInternship);
router.post('/', authorize('admin'), validate(createInternshipSchema), createInternship);
router.patch('/:id', authorize('admin'), validate(updateInternshipSchema), updateInternship);
router.post('/:id/progress-notes', authorize('admin'), addInternshipProgressNote);
router.post('/:id/reviews', authorize('admin'), addInternshipReview);
router.post('/:id/completion', authorize('admin'), validate(completeInternshipActionSchema), handleInternshipCompletion);
router.post('/:id/convert', authorize('admin'), validate(convertInternSchema), convertInternToEmployee);
router.delete('/:id', authorize('admin'), removeInternship);

export default router;
