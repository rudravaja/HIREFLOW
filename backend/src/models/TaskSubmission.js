import mongoose from 'mongoose';

const taskSubmissionSchema = new mongoose.Schema(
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
    version: {
      type: Number,
      required: true,
      min: 1,
    },
    completionDescription: {
      type: String,
      required: true,
      trim: true,
    },
    workSummary: {
      type: String,
      trim: true,
      default: '',
    },
    githubUrl: {
      type: String,
      trim: true,
      default: '',
    },
    liveUrl: {
      type: String,
      trim: true,
      default: '',
    },
    comments: {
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
    reviewStatus: {
      type: String,
      enum: ['Pending Review', 'Approved', 'Revision Requested'],
      default: 'Pending Review',
      index: true,
    },
    mentorFeedback: {
      type: String,
      trim: true,
      default: '',
    },
    improvementSuggestions: {
      type: String,
      trim: true,
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

taskSubmissionSchema.index({ taskId: 1, version: -1 });

export const TaskSubmission = mongoose.model('TaskSubmission', taskSubmissionSchema);
