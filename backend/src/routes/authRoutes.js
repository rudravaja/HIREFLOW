import { Router } from 'express';
import {
  login,
  refresh,
  logout,
  getMe,
  updateProfile,
  changePassword,
  serveAvatarFile,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadAvatar } from '../middleware/upload.js';
import {
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
} from '../validators/authValidator.js';

const router = Router();

router.post('/login', validate(loginSchema), login);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.get('/avatar-file/:fileName', serveAvatarFile);
router.get('/me', authenticate, getMe);
router.patch(
  '/profile',
  authenticate,
  uploadAvatar.single('avatar'),
  validate(updateProfileSchema),
  updateProfile
);
router.patch('/change-password', authenticate, validate(changePasswordSchema), changePassword);

export default router;
