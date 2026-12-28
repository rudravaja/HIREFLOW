import mongoose from 'mongoose';

const schedulingLockSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },
    owner: {
      type: String,
      required: true,
    },
    lockedUntil: {
      type: Date,
      required: true,
    },
  },
  { versionKey: false }
);

export const SchedulingLock = mongoose.model('SchedulingLock', schedulingLockSchema);
