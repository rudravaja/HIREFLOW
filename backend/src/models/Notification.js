import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['interview', 'internship', 'onboarding', 'recruitment', 'task', 'daily_log', 'system'],
      default: 'system',
      index: true,
    },
    link: {
      type: String,
      trim: true,
      default: '',
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    isImportant: {
      type: Boolean,
      default: false,
    },
    relatedEntity: {
      entityType: { type: String, default: '' },
      entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    },
  },
  { timestamps: true }
);

notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index(
  { isRead: 1, readAt: 1 },
  {
    name: 'notification_cleanup_eligible_idx',
    partialFilterExpression: {
      isRead: true,
      readAt: { $type: 'date' },
    },
  }
);

export const Notification = mongoose.model('Notification', notificationSchema);
