import { Router } from 'express';
import {
  listUsers,
  listAssignableUsers,
  getUserAccessStatus,
  createUser,
  updateUser,
  resetUserPassword,
  deleteUser,
  provisionRole,
  updateUserRoles,
  resendInvitation,
  sendPasswordSetupLink,
} from '../controllers/userController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createUserSchema,
  updateUserSchema,
  resetUserPasswordSchema,
  provisionRoleSchema,
  updateUserRolesSchema,
} from '../validators/userValidator.js';

const router = Router();

router.use(authenticate);

// Assignable users dropdown (accessible to Admin & Recruiter)
router.get('/assignable', authorize('admin', 'recruiter'), listAssignableUsers);
router.get('/:id/access-status', authorize('admin', 'recruiter'), getUserAccessStatus);

// Admin-only user management
router.get('/', authorize('admin'), listUsers);
router.post('/', authorize('admin'), validate(createUserSchema), createUser);
router.post('/provision-role', authorize('admin'), validate(provisionRoleSchema), provisionRole);
router.patch('/:id/roles', authorize('admin'), validate(updateUserRolesSchema), updateUserRoles);
router.post('/:id/resend-invite', authorize('admin'), resendInvitation);
router.post('/:id/send-reset-link', authorize('admin'), sendPasswordSetupLink);
router.patch('/:id', authorize('admin'), validate(updateUserSchema), updateUser);
router.post('/:id/reset-password', authorize('admin'), validate(resetUserPasswordSchema), resetUserPassword);
router.delete('/:id', authorize('admin'), deleteUser);

export default router;
