import { Router } from 'express';
import {
  listUsers,
  listAssignableUsers,
  createUser,
  updateUser,
  deleteUser,
} from '../controllers/userController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createUserSchema, updateUserSchema } from '../validators/userValidator.js';

const router = Router();

router.use(authenticate);

// Assignable users dropdown (accessible to Admin & Recruiter)
router.get('/assignable', authorize('admin', 'recruiter'), listAssignableUsers);

// Admin-only user management
router.get('/', authorize('admin'), listUsers);
router.post('/', authorize('admin'), validate(createUserSchema), createUser);
router.patch('/:id', authorize('admin'), validate(updateUserSchema), updateUser);
router.delete('/:id', authorize('admin'), deleteUser);

export default router;
