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

const taskSubmissionSchema = new mongoose.Schema(
  {
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'InternTask', required: true, index: true },
    internshipId: { type: mongoose.Schema.Types.ObjectId, ref: 'Internship', required: true, index: true },
    internId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    version: { type: Number, required: true, default: 1 },
    completionDescription: { type: String, required: true, trim: true },
    workSummary: { type: String, trim: true, default: '' },
    githubUrl: { type: String, trim: true, default: '' },
    liveUrl: { type: String, trim: true, default: '' },
    comments: { type: String, trim: true, default: '' },
    attachments: { type: [attachmentSchema], default: [] },
    reviewStatus: {
      type: String,
      enum: ['Pending Review', 'Approved', 'Revision Requested'],
      default: 'Pending Review',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    mentorFeedback: { type: String, trim: true, default: '' },
    improvementSuggestions: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

taskSubmissionSchema.index({ taskId: 1, version: -1 });
taskSubmissionSchema.index({ internshipId: 1, reviewStatus: 1 });

export const TaskSubmission = mongoose.model('TaskSubmission', taskSubmissionSchema);
