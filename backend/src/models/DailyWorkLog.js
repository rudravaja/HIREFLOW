import mongoose from 'mongoose';

const dailyWorkLogSchema = new mongoose.Schema(
  {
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
    mentorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    reportDate: {
      type: String, // YYYY-MM-DD
      required: true,
      index: true,
    },
    workSummary: {
      type: String,
      required: true,
      trim: true,
    },
    tasksWorkedOn: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'InternTask',
      },
    ],
    topicsCovered: {
      type: String,
      trim: true,
      default: '',
    },
    technologiesUsed: {
      type: [String],
      default: [],
    },
    problemsFaced: {
      type: String,
      trim: true,
      default: '',
    },
    solutionsImplemented: {
      type: String,
      trim: true,
      default: '',
    },
    newThingsLearned: {
      type: String,
      trim: true,
      default: '',
    },
    timeSpentHours: {
      type: Number,
      default: 4,
      min: 0,
      max: 24,
    },
    tomorrowsPlan: {
      type: String,
      trim: true,
      default: '',
    },
    referenceLinks: {
      type: [String],
      default: [],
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
    status: {
      type: String,
      enum: ['Draft', 'Submitted', 'Reviewed'],
      default: 'Submitted',
      index: true,
    },
    mentorComment: {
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

dailyWorkLogSchema.index({ internId: 1, reportDate: 1 }, { unique: true });

export const DailyWorkLog = mongoose.model('DailyWorkLog', dailyWorkLogSchema);
