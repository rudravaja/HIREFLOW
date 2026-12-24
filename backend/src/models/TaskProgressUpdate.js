import mongoose from 'mongoose';

const taskProgressUpdateSchema = new mongoose.Schema(
  {
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InternTask',
      required: true,
      index: true,
    },
    internshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Internship',
      required: true,
      index: true,
    },
    internId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    workCompleted: {
      type: String,
      required: true,
      trim: true,
    },
    progressPercent: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    timeSpentHours: {
      type: Number,
      default: 1,
      min: 0,
    },
    challenges: {
      type: String,
      trim: true,
      default: '',
    },
    nextSteps: {
      type: String,
      trim: true,
      default: '',
    },
    attachments: {
      type: [
        {
          url: { type: String, required: true },
          publicId: { type: String, default: '' },
          originalName: { type: String, required: true },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

taskProgressUpdateSchema.index({ taskId: 1, createdAt: -1 });

export const TaskProgressUpdate = mongoose.model('TaskProgressUpdate', taskProgressUpdateSchema);
