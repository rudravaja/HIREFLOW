import mongoose from 'mongoose';
import { Notification } from '../models/Notification.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AppError } from '../utils/AppError.js';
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
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new AppError('Invalid notification ID', 400);
  }

  const now = new Date();
  // Preserve original readAt if already marked as read
  const notification =
    (await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientId: req.user._id, isRead: false },
      { $set: { isRead: true, readAt: now } },
      { new: true }
    ).lean()) ||
    (await Notification.findOne({ _id: req.params.id, recipientId: req.user._id }).lean());

  if (!notification) {
    throw new AppError('Notification not found', 404);
  }

  const unreadCount = await Notification.countDocuments({
    recipientId: req.user._id,
    isRead: false,
  });

  return sendSuccess(res, { data: { notification, unreadCount } });
});

export const markNotificationUnread = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new AppError('Invalid notification ID', 400);
  }

  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipientId: req.user._id },
    { $set: { isRead: false, readAt: null } },
    { new: true }
  ).lean();

  if (!notification) {
    throw new AppError('Notification not found', 404);
  }

  const unreadCount = await Notification.countDocuments({
    recipientId: req.user._id,
    isRead: false,
  });

  return sendSuccess(res, { data: { notification, unreadCount } });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const now = new Date();
  const result = await Notification.updateMany(
    { recipientId: req.user._id, isRead: false },
    { $set: { isRead: true, readAt: now } }
  );
  return sendSuccess(res, {
    message: 'All notifications marked as read',
    data: { unreadCount: 0, modifiedCount: result.modifiedCount },
  });
});

export const triggerAutomationChecks = asyncHandler(async (req, res) => {
  const result = await runAutomationChecks();
  return sendSuccess(res, {
    message: 'Automation checks completed',
    data: result,
  });
});
