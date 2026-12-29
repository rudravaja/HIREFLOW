import { Router } from 'express';
import {
  listNotifications,
  markNotificationRead,
  markNotificationUnread,
  markAllNotificationsRead,
  triggerAutomationChecks,
} from '../controllers/notificationController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', listNotifications);
router.patch('/:id/read', markNotificationRead);
router.patch('/:id/unread', markNotificationUnread);
router.post('/mark-all-read', markAllNotificationsRead);
router.post('/run-automation', authorize('admin'), triggerAutomationChecks);

export default router;
