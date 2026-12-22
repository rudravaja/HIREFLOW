import { Notification } from '../models/Notification.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { runAutomationChecks } from '../jobs/automationJob.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const { limit = 25 } = req.query;
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ recipientId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(Math.min(50, Number(limit)))
      .lean(),
    Notification.countDocuments({ recipientId: req.user._id, isRead: false }),
  ]);

  return sendSuccess(res, {
    data: { notifications, unreadCount },
  });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipientId: req.user._id },
    { isRead: true },
    { new: true }
  ).lean();

  return sendSuccess(res, { data: notification });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipientId: req.user._id, isRead: false },
    { isRead: true }
  );
  return sendSuccess(res, { message: 'All notifications marked as read' });
});

export const triggerAutomationChecks = asyncHandler(async (req, res) => {
  const result = await runAutomationChecks();
  return sendSuccess(res, {
    message: 'Automation checks completed',
    data: result,
  });
});
