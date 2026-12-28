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
  createInternAccount,
  resendInternCredentials,
  deactivateInternAccount,
} from '../controllers/internshipController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createInternshipSchema,
  updateInternshipSchema,
  completeInternshipActionSchema,
  convertInternSchema,
  createInternAccountSchema,
  resendInternCredentialsSchema,
} from '../validators/internshipValidator.js';

const router = Router();

router.use(authenticate, authorize('admin', 'recruiter'));

router.get('/', listInternships);
router.get('/:id', getInternship);
router.post('/', authorize('admin'), validate(createInternshipSchema), createInternship);
router.patch('/:id', authorize('admin'), validate(updateInternshipSchema), updateInternship);
router.post('/:id/create-account', authorize('admin'), validate(createInternAccountSchema), createInternAccount);
router.post('/:id/resend-credentials', authorize('admin'), validate(resendInternCredentialsSchema), resendInternCredentials);
router.patch('/:id/deactivate-account', authorize('admin'), deactivateInternAccount);
router.post('/:id/progress-notes', authorize('admin'), addInternshipProgressNote);
router.post('/:id/reviews', authorize('admin'), addInternshipReview);
router.post('/:id/completion', authorize('admin'), validate(completeInternshipActionSchema), handleInternshipCompletion);
router.post('/:id/convert', authorize('admin'), validate(convertInternSchema), convertInternToEmployee);
router.delete('/:id', authorize('admin'), removeInternship);

export default router;
