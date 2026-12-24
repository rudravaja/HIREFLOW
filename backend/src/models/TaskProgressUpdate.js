import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    mimeType: { type: String, default: '' },
  },
  { _id: false }
);

const taskProgressUpdateSchema = new mongoose.Schema(
  {
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'InternTask', required: true, index: true },
    internshipId: { type: mongoose.Schema.Types.ObjectId, ref: 'Internship', required: true, index: true },
    internId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workCompleted: { type: String, required: true, trim: true },
    progressPercent: { type: Number, required: true, min: 0, max: 100 },
    timeSpentHours: { type: Number, required: true, min: 0, max: 24 },
    challengesFaced: { type: String, trim: true, default: '' },
    nextSteps: { type: String, trim: true, default: '' },
    hasBlocker: { type: Boolean, default: false },
    attachments: { type: [attachmentSchema], default: [] },
  },
  { timestamps: true }
);

taskProgressUpdateSchema.index({ taskId: 1, createdAt: -1 });

export const TaskProgressUpdate = mongoose.model('TaskProgressUpdate', taskProgressUpdateSchema);
