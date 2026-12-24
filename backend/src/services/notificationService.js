import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';

export const createNotification = async ({
  recipientId,
  title,
  message,
  type = 'system',
  link = '',
  relatedEntity = {},
}) => {
  try {
    return await Notification.create({
      recipientId,
      title,
      message,
      type,
      link,
      relatedEntity,
    });
  } catch (err) {
    console.error('Failed to create notification:', err.message);
    return null;
  }
};

export const notifyRoles = async ({
  roles = ['admin'],
  title,
  message,
  type = 'system',
  link = '',
  relatedEntity = {},
}) => {
  try {
    const users = await User.find({ role: { $in: roles }, isActive: true }).select('_id').lean();
    if (!users.length) return [];
    const docs = users.map((u) => ({
      recipientId: u._id,
      title,
      message,
      type,
      link,
      relatedEntity,
    }));
    return await Notification.insertMany(docs);
  } catch (err) {
    console.error('Failed to notify roles:', err.message);
    return [];
  }
};
